# 05 · 分享演示手册

> 给今晚分享准备的逐分钟脚本：讲什么、打开哪个文件、执行哪条命令、观众可能问什么。
> 每一段都附「逐字稿」，主语完整、句子独立，可以直接照着念。页面里的源码链接会跳到 GitHub `main` 分支对应文件。

## 时间分配与节奏图

```mermaid
flowchart TB
    P1["0–3 min<br/>破题：依赖指向领域层"] --> P2["3–8 min<br/>一次下单穿过四层"]
    P2 --> P3["8–14 min<br/>聚合根、值对象、状态机、事件"]
    P3 --> P4["14–18 min<br/>五步法从需求反推模型"]
    P4 --> P5["18–23 min<br/>Modulith 对照 + 现场演示"]
    P5 --> P6["23–25 min<br/>踩坑与收尾"]
```

| 时长 | 段落 | 对应页面 | 核心信息 |
|:---|:---|:---|:---|
| 0–3 min | 破题：为什么分层 | 首页 + [01](/01-ddd-quick-guide) | DDD 的重点不是四层，是依赖指向领域层 |
| 3–8 min | 一条调用链走完四层 | [01](/01-ddd-quick-guide) §2 | 一次 `POST /api/orders` 经过 5 个类 |
| 8–14 min | 深入领域内核 | [02](/02-aggregate-domain-events) | 聚合根、值对象、状态机、领域事件 |
| 14–18 min | 从需求反推建模 | [03](/03-from-requirements-to-domain) | 五步法，聚焦"退款"案例 |
| 18–23 min | 换一种切法 + 现场演示 | [04](/04-spring-modulith-guide) | 按业务能力切分、事件驱动、边界守护测试 |
| 23–25 min | 踩坑与收尾 | [06](/06-pitfalls-and-faq) | 真实踩过的坑 + 三句话总结 |

若只有 20 分钟：压缩第 4 段到第 5 步的一句话，把现场演示缩到「创建订单 → 支付 → 退款」三条 curl。

## 逐段讲解脚本

### 0–3 min｜破题

打开首页，指向签名区「所有依赖，指向领域层」，再点开首页的四层依赖图。

逐字稿：

> 各位好，今天我想用一个能跑起来的电商订单项目，把 DDD 从概念落到代码。很多人第一次学 DDD，会先去背聚合根、值对象、限界上下文这些名词，背完以后还是不知道代码该怎么写。这个仓库只做一件事：把"依赖方向"用 Maven 模块和真实代码固定下来。
>
> 大家看首页这张四层结构图。最外层是接口层，负责 HTTP 请求和参数校验；往里是应用层，负责编排一次用例；再往里是领域层，放着订单、金额、地址、状态机这些真正的业务概念；最下面是基础设施层，负责把订单存起来。所有箭头都指向中间的领域层，领域层自己不认识 Spring，也不认识数据库。
>
> 这个约束不是靠口头约定，而是能直接验证的：domain 模块的 pom.xml 只依赖 common 一个模块，没有任何 Spring、JPA 或 MyBatis。业务规则因此能脱离框架，用纯 JUnit 独立测试。今晚我就沿着这条依赖方向，带大家从一次下单请求开始，一层一层往里看。

### 3–8 min｜一条调用链走完四层

打开 [01 · 一次下单穿过四层](/01-ddd-quick-guide#2-一次下单穿过四层)，先展示时序图，再依次点开表格里的 5 个源码链接：

1. [OrderController.create](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) — `@Valid` 入口校验。
2. [OrderAppService.createOrder](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) — 装配值对象与聚合根，**没有一行业务 `if`**。
3. [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) — 构造函数算总额、置初始状态、登记 `OrderCreatedEvent`。
4. [OrderRepository](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) — 接口在领域层。
5. [InMemoryOrderRepository](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) — 实现在基础设施层。

逐字稿：

> 现在我们把一次真实的 POST /api/orders 请求从头走到尾。请看时序图，客户端发来一段 JSON，第一站是 OrderController。Controller 上的 @Valid 会先触发 JSR-303 参数校验，把空的userId、空的地址、负数单价挡在门外，然后它把请求 DTO 交给 OrderAppService。
>
> 第二站是应用服务。应用服务做的事情只有装配：它把请求里的省份、城市、区县、详情拼成 Address 值对象，把单价包成 Money 值对象，把商品行变成 OrderItem，最后创建 Order 聚合根。请大家打开 OrderAppService.createOrder 看一下，这里面没有一行判断业务规则的 if。
>
> 第三站是 Order 的构造函数。它在这一刻把订单项列表冻结成不可变列表，把初始状态设为 CREATED，用 reduce 把每一行的小计累加成 totalAmount，并登记一条 OrderCreatedEvent。到这里，业务规则已经全部落地了。
>
> 第四站和第五站是持久化。应用服务调用的是领域层定义的 OrderRepository 接口，运行时真正执行的是基础设施层的 InMemoryOrderRepository，它用一个 ConcurrentHashMap 把订单存下来。接口在 domain，实现在 infrastructure，这就是依赖倒置在这份代码里的具体样子。所以我说，依赖倒置不是一句口号，就是"接口在 domain、实现在 infrastructure"这一行事实。

### 8–14 min｜深入领域内核

打开 [02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events)，按「类图 → 状态图 → Money → 事件缺口图」的顺序讲：

1. **聚合根**：`totalAmount` 是冗余字段，但由构造函数 `reduce(Money::add)` 推导，杜绝"明细和总额两个真相"。
2. **值对象**：[Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 用 `compareTo` 判等、`stripTrailingZeros` 算 `hashCode`，避免 `1.0` 与 `1.00` 不相等的经典坑。
3. **状态机**：[OrderStatus.canTransitTo](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java) 用 `switch` 表达式，新增状态编译期强制覆盖。
4. **领域事件**：`OrderEvent` 是抽象类，自带 `occurredAt`；`OrderCreatedEvent` / `OrderPaidEvent` 继承它。主示例故意只收集、不发布，留作练习。

逐字稿：

> 看完分层，我们把镜头推近，看业务规则具体关在哪些对象里。先看这张类图，中间是 Order 聚合根，它管着一组 OrderItem，同时持有 Address 和 Money 两个值对象，状态交给 OrderStatus 枚举判断。仓储接口指向 Order，而不是指向 OrderItem，这说明外部只能按整个订单来存取，不存在"单独改一行订单项"的入口。
>
> 先说聚合根。Order 里的 totalAmount 是一个冗余字段，冗余本身不可怕，可怕的是有人绕过领域方法直接改它。这里构造函数用 reduce 从明细推导总额，而且把 items 包成不可变列表，所以"明细和总额两个真相"这个问题被从源头挡住了。
>
> 再说状态机。请看这张状态图，订单从 CREATED 出发可以支付或取消，支付后可以发货或申请退款，发货后可以签收或申请退款，退款中完成退款就到 REFUNDED，最下面三个是终态。所有这些规则集中在 OrderStatus.canTransitTo 一个 switch 表达式里。用 Java 21 的 switch 表达式有一个工程上的好处：将来新增一个状态，编译器会强迫我们补齐每个分支，不会漏改。
>
> 再说值对象。Money 用 compareTo 判等、用 stripTrailingZeros 算 hashCode，解决的是 BigDecimal 里 1.0 和 1.00 不相等这个经典坑；构造函数挡住负数，add 方法挡住币种不一致。把这些规则收进 Money 类型以后，任何调用方都不必再重复写校验。
>
> 最后看领域事件。主示例里 Order 会把 OrderCreatedEvent 和 OrderPaidEvent 收集进自己的 domainEvents 列表，popEvents 负责取走并清空。但请大家看这张流程图的虚线：生产代码里没有任何地方调用 popEvents，只有单元测试调用它。这是刻意留的教学缺口，目的是先把"收集事件"和"发布事件"这两件事分清楚，第四章再看框架版怎么补齐。

### 14–18 min｜从需求反推建模

打开 [03 · 从需求到领域模型](/03-from-requirements-to-domain)，先展示五步法流程图，再展示退款用例时序图与异常映射图，聚焦第 3、5 步：

- 先有状态机 `PAID / SHIPPED → REFUNDING → REFUNDED`，再由 `Order.requestRefund()` 委托它；
- `OrderDomainService` 目前只是转发，因为还没有"支付聚合"；等出现"退款金额 ≤ 已支付金额"的需求，它才真正有跨聚合价值。

逐字稿：

> 前面都是读现成代码，这一页我们反过来，看拿到一句需求以后怎么一步步建出模型。请看五步法：第一步提炼统一语言，第二步划聚合边界，第三步定义状态机，第四步分配规则归属，第五步编排用例。这五步的顺序很重要，如果一上来就先设计数据库表和 Controller，业务规则往往就会被挤到各个 Service 里。
>
> 我们用仓库里已经落地的退款流程举例。需求说：支付或发货以后可以申请退款，退款中不能重复申请，退款完成订单结束。第一步把名词和动词列出来，名词落成了 OrderStatus 的枚举值，动词落成了 Order 的方法。第二步判断订单和订单项必须一起变，库存因为不共享同一个一致性边界，所以独立出去。
>
> 第三步把合法流转集中写成状态机，PAID 和 SHIPPED 才能进入 REFUNDING，再由 Order.requestRefund 委托它。第四步判断规则归属：现在退款只涉及 Order 一个聚合，所以 OrderDomainService 只是转发；如果将来需求变成"退款金额不能超过已支付金额"，那就需要同时读取支付聚合，领域服务才真正承担跨聚合编排。
>
> 第五步请看这张退款时序图。应用服务先加载订单，找不到就抛 BizException，交给异常处理器变成 HTTP 400；找到后委托领域服务，领域服务让 Order 自己校验状态机；状态不合法就抛 IllegalStateException，变成 HTTP 409；一切合法才保存并返回 ok。这里我还想主动指出一个实现取舍：BizException 里的业务码写的是 404，但处理器统一返回 HTTP 400，这是当前代码的行为，不是标准 REST 的 404。
>
> 所以 DDD 到底解决什么问题？一句话：把业务规则放到离数据最近、最容易测试的地方。

### 18–23 min｜Modulith 对照 + 现场演示

打开 [04 · Spring Modulith](/04-spring-modulith-guide)，先展示模块结构图与切分对照图，再展示完成订单事件流时序图，讲三个对比：

| 维度 | 四层主示例 | Modulith 示例 |
|:---|:---|:---|
| 切分依据 | 技术角色 | 业务能力（order / inventory / notification） |
| 边界守护 | Maven 单向依赖 | `ModularityTests#verifiesModularStructure` 自动校验 |
| 可靠事件 | 未发布（教学缺口） | `EVENT_PUBLICATION` 表 + 失败重投 |

逐字稿：

> 现在业务模块变多了，代码该怎么组织？请看这张左右对照图。左边是第一章的四层架构，按技术角色横着切；右边是 Modulith 示例，按业务能力竖着切，订单、库存、通知各自成一个模块。两种切法不冲突，模块内部照样可以用四层思想。项目小的时候左边更直观，业务线和团队多了以后，右边更容易防止互相侵入。
>
> 请看模块结构图。每个业务模块的根包是公共 API，internal 子包藏起内部实现。订单模块通过 OrderCompleted 事件通知库存模块和通知模块，发布方不需要知道谁在监听。Spring Modulith 的 verify 方法会把"不许跨模块引用 internal"变成自动化测试，谁越界谁红灯。
>
> 再看完成订单的事件流时序图。OrderManagement.complete 先让聚合根改状态并 registerEvent，repository.save 时 Spring Data 自动发布事件，同时 EVENT_PUBLICATION 表记录投递。等订单事务提交以后，@ApplicationModuleListener 才在独立事务里异步扣减库存、发送通知。注意那个"异步"：complete 返回时，库存扣减可能还没执行完，所以现场演示时如果 H2 控制台暂时没变化，刷新一次就好；集成测试里用的是 5 秒有界轮询。
>
> 接下来我切到终端，现场跑一遍两个服务。

### 23–25 min｜踩坑与收尾

打开 [06 · 踩坑记录与常见误区](/06-pitfalls-and-faq)，挑两条讲，然后念收尾三句话。

逐字稿：

> 最后分享两个真实踩过的坑。第一个是 BigDecimal 的判等，1.0 和 1.00 在 equals 下不相等，所以 Money 用 compareTo 判等、用 stripTrailingZeros 算 hashCode，两边必须成对改。第二个是测试顺序假绿，OrderModuleTests 单跑会报 STOCK_ITEM 表不存在，全量跑却碰巧通过，因为先跑的集成测试已经在共享内存库里建好了表；后来用 @TestPropertySource 强制建表并跳过 data.sql 才彻底隔离。这些坑在文档第六篇都附了代码和提交证据。
>
> 收尾我用三句话：第一，DDD 的落点不是四层包名，而是业务规则有一个干净、可测试的家；第二，判断规则放对没有，看两点，测它要不要启动 Spring，改它要不要动一堆调用点；第三，先看纯 Java 版理解原理，再看 Modulith 版理解工程化。谢谢大家，欢迎提问。

## 现场演示拓扑

```mermaid
flowchart TB
    subgraph A["终端 A：8080 四层主示例"]
        A1["mvn -pl start spring-boot:run"] --> A2["创建 → 查询 → 支付 → 申请退款 → 完成退款"]
        A2 --> A3["GlobalExceptionHandler<br/>重复支付 409 / 找不到订单 400"]
    end
    subgraph B["终端 B：8081 Modulith 示例"]
        B1["mvn -pl modulith spring-boot:run"] --> B2["下单 → 完成订单"]
        B2 --> B3["H2 控制台<br/>STOCK_ITEM / EVENT_PUBLICATION"]
    end
```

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

**Q：聚合和限界上下文有什么区别？**
A：聚合是**一致性边界**，决定哪些对象必须在同一次操作中保持一致，本仓库的 `Order` 就是一个聚合；限界上下文是**模型与术语的边界**，决定一组概念在哪里生效，本仓库 Modulith 示例的 `order` / `inventory` / `notification` 模块是这一边界的雏形。一个限界上下文通常包含多个聚合。

**Q：DDD 和微服务是什么关系？**
A：DDD 是建模方法，微服务是部署形态，两者没有绑定关系。先用战略设计划清业务边界，再决定每个边界是留在同一个进程里还是拆成独立服务；本仓库两套示例都在单体进程中落地了 DDD。

**Q：怎么判断代码是贫血模型还是充血模型？**
A：看业务规则写在领域对象里还是全在 Service 里。本仓库 `Order` 提供 `pay()`、`requestRefund()` 等方法并自己校验状态机，属于充血模型；`OrderAppService` 只负责装配、加载与持久化，不含业务规则的 `if`。

## 落地路径参考（团队实践，非本仓库已实现）

以下内容整理自《DDD 在 Spring 团队里的落地实践》分享材料，用于回答"回去之后怎么开始"，与本仓库代码事实分开标注。

**四步走：**

1. **事件风暴圈上下文**：用 90 分钟贴出领域事件、命令、聚合，圈出限界上下文候选；
2. **选试点**：优先选业务规则复杂且变更频繁、调用方少且边界清晰、有明确负责人的模块；
3. **绞杀者模式**：新需求只写新模块，老入口做适配层转发，老逻辑逐步下线；
4. **度量与推广**：一个上下文迁完并跑稳一个季度，再迁下一个。

**不要选作试点的场景**：核心交易主链路、正在大改的模块、没有测试覆盖的模块。也不要为了"统一"去重构 800 行的历史 Service。

**建议跟踪的度量指标：**

| 指标 | 说明 |
|:---|:---|
| 需求平均改动文件数 | 越少说明边界越清晰 |
| 缺陷回归率 | 规则内聚后应下降 |
| 新人上手时间 | 能否只读 `domain` 包就理解业务 |
| `domain` 层单测覆盖率 | 核心域目标 70%+，且不依赖 Spring 容器 |

**可执行的三件事（参考材料节奏）：**

- 本周：挑一个规则最乱的模块做一次 90 分钟事件风暴；
- 本月：把该模块的规则从 Service 搬进聚合，其余不动，观察缺陷率；
- 本季度：沉淀团队的包结构模板与聚合、仓储、事件写法规范。

## 收尾三句话

1. DDD 的落点不是四层包名，而是**业务规则有一个干净、可测试的家**。
2. 判断规则放对没有，看两点：测它要不要启动 Spring；改它要不要动一堆调用点。
3. 先看纯 Java 版理解原理，再看 Modulith 版理解工程化——[06 · 踩坑与常见误区](/06-pitfalls-and-faq) 留作复盘。
