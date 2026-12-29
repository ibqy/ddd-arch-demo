# 05 · 分享演示手册

> 给今晚分享准备的逐分钟脚本：讲什么、打开哪个文件、执行哪条命令、观众可能问什么。
> 页面里的源码链接会直接跳到 GitHub `main` 分支对应文件，可现场点开。

## 时间分配

| 时长 | 段落 | 对应页面 | 核心信息 |
|:---|:---|:---|:---|
| 0–3 min | 破题：为什么分层 | 首页 + [01](/01-ddd-quick-guide) | DDD 的重点不是四层，是依赖指向领域层 |
| 3–8 min | 一条调用链走完四层 | [01](/01-ddd-quick-guide) §2 | 一次 `POST /api/orders` 经过 5 个类 |
| 8–14 min | 深入领域内核 | [03](/03-aggregate-domain-events) | 聚合根、值对象、状态机、领域事件 |
| 14–18 min | 从需求反推建模 | [04](/04-from-requirements-to-domain) | 五步法，聚焦"退款"案例 |
| 18–23 min | 换一种切法 + 现场演示 | [02](/02-spring-modulith-guide) | 按业务能力切分、事件驱动、边界守护测试 |
| 23–25 min | 踩坑与收尾 | [06](/06-pitfalls-and-faq) | 真实踩过的坑 + 三句话总结 |

若只有 20 分钟：压缩第 4 段到第 5 步的一句话，把现场演示缩到「创建订单 → 支付 → 退款」三条 curl。

## 逐段讲解脚本

### 0–3 min｜破题

打开首页，指向签名区「所有依赖，指向领域层」。

讲法：

> 很多人学 DDD 第一反应是记概念：聚合根、值对象、限界上下文。这个仓库只做一件事——把"依赖方向"用 Maven 模块和真实代码固定下来。
> [domain/pom.xml](../domain/pom.xml) 只依赖 `common`，没有任何 Spring、JPA、MyBatis。业务规则因此能脱离框架独立测试。

### 3–8 min｜一条调用链走完四层

打开 [01 · 一次下单穿过四层](/01-ddd-quick-guide#2-一次下单穿过四层)，依次点开表格里的 5 个源码链接：

1. [OrderController.create](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) — `@Valid` 入口校验。
2. [OrderAppService.createOrder](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) — 装配值对象与聚合根，**没有一行业务 `if`**。
3. [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) — 构造函数算总额、置初始状态、登记 `OrderCreatedEvent`。
4. [OrderRepository](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) — 接口在领域层。
5. [InMemoryOrderRepository](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) — 实现在基础设施层。

收口句：「依赖倒置不是口号，就是 '接口在 domain、实现在 infrastructure' 这一行事实。」

### 8–14 min｜深入领域内核

打开 [03 · 聚合根、值对象与领域事件](/03-aggregate-domain-events)，按下面顺序讲：

1. **聚合根**：`totalAmount` 是冗余字段，但由构造函数 `reduce(Money::add)` 推导，杜绝"明细和总额两个真相"。
2. **值对象**：[Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 用 `compareTo` 判等、`stripTrailingZeros` 算 `hashCode`，避免 `1.0` 与 `1.00` 不相等的经典坑。
3. **状态机**：[OrderStatus.canTransitTo](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java) 用 `switch` 表达式，新增状态编译期强制覆盖。
4. **领域事件**：`OrderEvent` 是抽象类，自带 `occurredAt`；`OrderCreatedEvent` / `OrderPaidEvent` 继承它。主示例故意只收集、不发布，留作练习。

### 14–18 min｜从需求反推建模

打开 [04 · 从需求到领域模型](/04-from-requirements-to-domain)，只讲五步法表格 + 「退款」案例的第 3、5 步：

- 先有状态机 `PAID / SHIPPED → REFUNDING → REFUNDED`，再由 `Order.requestRefund()` 委托它；
- `OrderDomainService` 目前只是转发，因为还没有"支付聚合"；等出现"退款金额 ≤ 已支付金额"的需求，它才真正有跨聚合价值。

这句最能回应"DDD 到底解决什么问题": **把规则放到离数据最近、最容易测试的地方。**

### 18–23 min｜Modulith 对照 + 现场演示

打开 [02 · Spring Modulith](/02-spring-modulith-guide)，讲三个对比：

| 维度 | 四层主示例 | Modulith 示例 |
|:---|:---|:---|
| 切分依据 | 技术角色 | 业务能力（order / inventory / notification） |
| 边界守护 | Maven 单向依赖 | `ModularityTests#verifiesModularStructure` 自动校验 |
| 可靠事件 | 未发布（教学缺口） | `EVENT_PUBLICATION` 表 + 失败重投 |

然后现场跑命令（见下节）。

## 现场命令清单

> 前置：JDK 21+、Maven 3.9+；两个终端分别启动，端口互不冲突。

终端 A（四层主示例，8080）：

```bash
mvn -pl start spring-boot:run
```

```bash
curl -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{"userId":1,"province":"广东省","city":"深圳市","district":"南山区","detail":"科技园C座","items":[{"productId":101,"productName":"机械键盘","unitPrice":399,"quantity":1}]}'

curl http://localhost:8080/api/orders/1
curl -X POST http://localhost:8080/api/orders/1/pay
curl -X POST http://localhost:8080/api/orders/1/refund
curl -X POST http://localhost:8080/api/orders/1/refund/complete
```

终端 B（Modulith 示例，8081）：

```bash
mvn -pl modulith spring-boot:run
```

```bash
curl -X POST http://localhost:8081/api/orders \
  -H "Content-Type: application/json" \
  -d '{"productCode":"SKU-001","quantity":3}'
curl -X POST http://localhost:8081/api/orders/1/complete
curl http://localhost:8081/api/orders/1
```

打开 `http://localhost:8081/h2-console`，JDBC URL 填 `jdbc:h2:mem:modulith`，用户 `sa`、密码留空，查看：

- `SELECT * FROM STOCK_ITEM;` — `SKU-001` 的 `AMOUNT` 从 100 变为 97（初始数据见 [data.sql](../modulith/src/main/resources/data.sql)）。
- `SELECT * FROM EVENT_PUBLICATION;` — 查看事件投递记录（配置见 [application.yml](../modulith/src/main/resources/application.yml)）。

**现场注意**：`@ApplicationModuleListener` 是异步执行，`complete` 返回后库存扣减可能晚几十毫秒才可见；刷新一次 H2 控制台即可，不要当场断言"同步完成"。

## 现场异常速查

| 现象 | 原因 | 对应代码 |
|:---|:---|:---|
| 创建订单返回 400，`code` 为业务码 | `BizException` 统一映射为 HTTP 400；或 `@Valid` 校验失败 | [GlobalExceptionHandler](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/GlobalExceptionHandler.java)、[OrderCreateRequest](../application/src/main/java/com/xb/ddd/application/dto/OrderCreateRequest.java) |
| 重复支付返回 409 | `Order.pay()` 的 `assertStatus(CREATED)` 抛 `IllegalStateException` | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java)、`GlobalExceptionHandler` |
| `GET /api/orders/999` 返回 400 而非 404 | `OrderAppService` 抛 `BizException(404, ...)`，处理器统一返回 400 | [OrderAppService](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) |
| 8081 完成订单后库存暂未变化 | 监听器 `AFTER_COMMIT + @Async` 异步执行 | [IntegrationTests](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java) |
| H2 控制台查不到表 | JDBC URL 需填 `jdbc:h2:mem:modulith` | [application.yml](../modulith/src/main/resources/application.yml) |

## 高频 Q&A（基于本仓库代码）

**Q：四层架构和三层架构有什么区别？**
A：本仓库的 `application` 层对应用例编排，`domain` 层不是"数据访问层"，而是业务规则本身。区别不在层数，在于 `Order` 里有 `pay()` / `requestRefund()` 这类业务行为，而不是只有 getter/setter 的贫血模型。

**Q：为什么不直接在 `Order` 上加 `@Service` / `@Entity`？**
A：为了让 `domain` 保持框架无关。[domain/pom.xml](../domain/pom.xml) 只有 `common` 依赖；[DomainConfig](../start/src/main/java/com/xb/ddd/start/DomainConfig.java) 在启动层注册 `OrderDomainService`。Modulith 示例则相反，用了 JPA 注解和 `AbstractAggregateRoot`——那是"框架版工程化"的对照，不是同一套约束。

**Q：领域事件发出去会不会丢？**
A：主示例没有发布事件；Modulith 示例通过 `spring-modulith-starter-jpa` 的 `EVENT_PUBLICATION` 表在事务内记录投递，失败后重启自动重投。但**重投下的幂等处理本示例未实现**，生产环境需要自己补（见 [06](/06-pitfalls-and-faq)）。

**Q：这套代码能直接上生产吗？**
A：不能。主示例仓储是 `ConcurrentHashMap` 内存实现，无真实事务存储、无分布式事件总线、无认证；README 的「实现边界 / 教学简化 / 未实现」有完整清单。

**Q：什么时候该拆微服务？**
A：Modulith 文档给出的思路是先用模块边界 + `verify()` 把单体内务整理清楚，将来真要拆时按模块切割即可；拆分前必须评估分布式事务与运维成本。

## 收尾三句话

1. DDD 的落点不是四层包名，而是**业务规则有一个干净、可测试的家**。
2. 判断规则放对没有，看两点：测它要不要启动 Spring；改它要不要动一堆调用点。
3. 先看纯 Java 版理解原理，再看 Modulith 版理解工程化——[06 · 踩坑与常见误区](/06-pitfalls-and-faq) 留作复盘。
