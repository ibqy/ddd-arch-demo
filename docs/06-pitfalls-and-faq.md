# 06 · 踩坑记录与常见误区

> 这一页只收"代码里真实发生过、能查到证据"的坑。
> 每条按「现象 → 根因 → 证据 → 结论」写；工程建议会单独标注，不与代码事实混淆。

> 前面几章讲的是设计，这一页讲工程落地时真正踩过的坑。每一条都能在代码注释或提交记录里找到证据，不是凭经验编的。我挑两条最有代表性的演示时展开，其余留给大家复盘时对照。

## 1. `BigDecimal` 判等：`1.0` 不等于 `1.00`

- **现象**：金额值对象的相等性测试容易失败。
- **根因**：`BigDecimal.equals` 同时比较数值与标度（scale），`new BigDecimal("1.0").equals(new BigDecimal("1.00"))` 为 `false`。
- **证据**：[Money.java](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 的 `equals` 用 `amount.compareTo(money.amount) == 0`，`hashCode` 用 `amount.stripTrailingZeros()` 保证"相等对象哈希相等"。
- **结论**：金额判等用 `compareTo`，哈希用 `stripTrailingZeros`；两者必须成对修改，否则违反 `equals`/`hashCode` 契约。

## 2. 状态机用 `switch` 表达式，让新增状态成为编译期检查

- **现象**：用 `if-else` 链维护状态流转，新增枚举值后漏改一处，运行时才暴露。
- **根因**：`if-else` 不要求穷举枚举分支。
- **证据**：[OrderStatus.java](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java) 的 `canTransitTo` 使用 Java 21 `switch` 表达式覆盖全部 7 个状态。
- **结论**：状态流转集中在一个穷举式 `switch` 里，新增枚举值时编译器会要求补齐分支。

## 3. `unmodifiableList` 只保护列表结构

- **现象**：以为 `Collections.unmodifiableList(items)` 之后整个聚合就完全不可变。
- **根因**：它只阻止 `add` / `remove` / `set` 等列表结构修改；已经拿到 `OrderItem` 引用的调用方仍能访问元素对象的公开方法。
- **证据**：[Order.java](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 构造时包了 `unmodifiableList`，[OrderItem.java](../domain/src/main/java/com/xb/ddd/domain/model/order/OrderItem.java) 的 `quantity` 不是 `final`，但当前没有提供修改数量的方法。
- **结论**：当前不可变性靠"列表不可变 + 元素不暴露写方法"共同维持；将来若增加修改订单项数量的功能，入口必须放在 `Order` 上并同步重算 `totalAmount`。

## 4. `popEvents()` 收集了事件却无人发布

- **现象**：业务方法往 `domainEvents` 加事件，但运行应用后没有任何下游收到。
- **根因**：主示例的生产代码没有调用 `popEvents()`；全仓库只有 `OrderTest` 调用它做断言。
- **证据**：[Order.java](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 的 `popEvents()`、[OrderTest.java](../start/src/test/java/com/xb/ddd/OrderTest.java) 的 `popEvents_returnsAndClears` / `pay_publishesOrderPaidEvent`。
- **结论**：这是刻意保留的教学缺口。要补发布，在 `OrderAppService` 中 `save()` 之后取事件并交给 `ApplicationEventPublisher`；要工程化，看 [04 · Spring Modulith](/04-spring-modulith-guide) 的 `registerEvent()` + `EVENT_PUBLICATION`。

## 5. `@ApplicationModuleListener` 是异步，不是同步

- **现象**：`orders.complete(orderId)` 返回后立刻断言库存已扣减，测试偶发失败。
- **根因**：`@ApplicationModuleListener` 等价于 `@Async` + `@Transactional(REQUIRES_NEW)` + `@TransactionalEventListener(AFTER_COMMIT)`，在主事务提交后异步执行。
- **证据**：[IntegrationTests.java](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java) 顶部 2026-10-15 修正说明，以及测试中的 5 秒有界轮询（每 50 ms 检查一次）；[OrderCompletedListener.java](../modulith/src/main/java/com/xb/modulith/inventory/OrderCompletedListener.java) 的注解。
- **结论**：集成测试必须等待最终一致，不能假定 `complete()` 返回即扣库存完成。旧版文档曾写"同步执行"，已在本次文档修正中更正。

## 6. 测试顺序假绿：单跑失败、全量跑却通过

- **现象**：`OrderModuleTests` 单独运行必失败并报 `Table "STOCK_ITEM" not found`，全量跑 `mvn verify` 却通过。
- **根因**：同 JVM 先跑的集成测试已在共享具名内存库 `jdbc:h2:mem:modulith` 中建好表；Modulith `STANDALONE` 切片上下文覆盖 `ddl-auto` 不让 Hibernate 建表，而 `data.sql` 仍在初始化阶段执行。
- **证据**：[OrderModuleTests.java](../modulith/src/test/java/com/xb/modulith/order/OrderModuleTests.java) 顶部「踩坑记录（2026-10-20 修复）」及 `@TestPropertySource(properties = {"spring.jpa.hibernate.ddl-auto=create-drop", "spring.sql.init.mode=never"})`；commit `4ab7e9a`。
- **结论**：测试数据自备是隔离性的基本要求，不能依赖其他测试留下的表结构。

```mermaid
flowchart TD
    A["全量运行 mvn verify"] --> B["IntegrationTests 先启动<br/>共享具名内存库 jdbc:h2:mem:modulith"]
    B --> C["Hibernate 建好 STOCK_ITEM 表"]
    C --> D["OrderModuleTests 切片上下文运行<br/>覆盖 ddl-auto 不建表"]
    D --> E["data.sql 仍执行 INSERT"]
    E --> F["全量跑碰巧通过（假绿）"]
    G["单独运行 OrderModuleTests"] --> H["没有前置测试建表"]
    H --> I["data.sql 执行失败<br/>Table STOCK_ITEM not found"]
    F --> J["修复：@TestPropertySource<br/>强制 create-drop + sql.init.mode=never"]
    I --> J
```

> 这个坑最值得讲，因为它不是功能 bug，而是测试隔离性问题。OrderModuleTests 单独跑必失败，报 STOCK_ITEM 表不存在；全量跑却能过。根因是同 JVM 里先跑的集成测试已经在共享的具名内存库里建好了表，切片测试自己不建表，却碰巧捡到了别人建的表。修复方式是用 @TestPropertySource 显式强制建表并跳过 data.sql，让这个测试自己准备自己需要的数据。

## 7. `data.sql` 需要幂等保护

- **现象**：模块切片测试与完整应用上下文共享同一个具名内存库，`data.sql` 可能被执行多次。
- **根因**：共享内存库 + 多次脚本初始化，直接 `INSERT` 会撞唯一键。
- **证据**：[data.sql](../modulith/src/main/resources/data.sql) 使用 `INSERT ... SELECT ... WHERE NOT EXISTS` 守卫。
- **结论**：教学示例用 `NOT EXISTS` 保持幂等；注释中也明确说明生产环境建议改用迁移工具或 `DELETE + INSERT` 策略。

## 8. `BizException(404, ...)` 实际返回 HTTP 400

- **现象**：查询不存在的订单，业务码写的是 404，但响应状态码是 400。
- **根因**：`GlobalExceptionHandler.handleBizException` 对所有 `BizException` 统一返回 `HttpStatus.BAD_REQUEST`，只在 body 里带回 `e.code()`。
- **证据**：[OrderAppService.java](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) 的 `new BizException(404, "订单不存在")`；[GlobalExceptionHandler.java](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/GlobalExceptionHandler.java) 的 `handleBizException`。
- **结论**：这是当前实现的行为，分享时被问到可以直接说明，不要把它当成标准 REST 404 来演示。

```mermaid
flowchart TD
    T["订单服务抛出异常"] --> V{"@Valid 校验失败?"}
    V -- 是 --> R400A["HTTP 400 校验错误"]
    V -- 否 --> W{"异常类型"}
    W -- "BizException(404, ...)" --> R400B["HTTP 400<br/>body.code=404"]
    W -- "IllegalStateException" --> R409["HTTP 409"]
```

> 把异常映射画成图，这个取舍就一目了然了。校验失败和 BizException 都走 400，只有状态守卫抛出的 IllegalStateException 走 409。BizException 里的 404 只是响应体里的业务码，不是 HTTP 状态码。现场如果被问到为什么查不到订单不返回 404，我们可以直接指着这张图说明当前实现和后续可以改进的点。

## 9. 容易混淆的两组概念

| 易混点 | 本仓库事实 |
|:---|:---|
| 两套示例的事件写法 | 主示例用 `abstract class OrderEvent` + 普通子类；Modulith 用 `record OrderCompleted`。二者都能表达不可变事件，不要混为一谈 |
| `OrderDomainService` 的作用 | 当前两个方法只是转发给 `Order`，尚无跨聚合逻辑；它的存在是为了示意"跨聚合规则该放哪" |
| `domain` 是否"零依赖" | 它只依赖 `common`（[domain/pom.xml](../domain/pom.xml)），不是绝对零依赖；零的是 Spring / JPA / MyBatis 等框架依赖 |
| `infrastructure` 依赖谁 | Maven 声明依赖 `application`（[infrastructure/pom.xml](../infrastructure/pom.xml)），借此传递获得 `domain`；它实现的仓储接口定义在 `domain` |

## 工程建议（非本仓库已实现，属于推测与延伸）

> 以下不是代码事实，是基于当前实现给出的生产化提醒，本示例均未实现。

```mermaid
flowchart TB
    P["EVENT_PUBLICATION 记录"] --> D1["第 1 次投递：扣库存"]
    D1 --> C{"监听器成功?"}
    C -- 否 --> R["记录保留，重启后重投"]
    R --> D2["第 2 次投递：可能再次扣库存"]
    C -- 是 --> OK["标记完成"]
    D2 -. "示例未实现幂等，生产需补" .-> WARN["重复副作用风险"]
```

1. **事件重投的幂等性**：`EVENT_PUBLICATION` 保证"至少一次"投递，不保证"恰好一次"。若监听器承担扣库存等有副作用的操作，生产环境需要按事件 ID 做幂等表或唯一约束，避免重复扣减。
2. **真实持久化与事务边界**：主示例用 `ConcurrentHashMap`，`@Transactional` 没有实际数据库事务支撑；替换 JPA/MyBatis 后应重新评估聚合保存时机与事件发布时机。
3. **并发下的状态流转**：`Order.status` 与 `Order.pay()` 等方法没有显式加锁或乐观锁；当前内存实现下 `assertStatus` 与状态赋值不是原子操作，高并发场景需要版本号或数据库条件更新。

> 最后这三条属于工程建议，不是本仓库已实现的功能，我特意和前面的代码事实分开。事件发布注册表保证的是"至少一次"投递，不保证"恰好一次"，所以扣库存这种有副作用的监听器在生产环境必须补幂等；主示例用内存 Map 存储，@Transactional 也没有真实数据库事务支撑；另外 Order 的状态判断与赋值目前不是原子操作，高并发场景需要乐观锁或数据库条件更新。把这些边界说清楚，比把教学项目吹成生产方案更负责任。

## 附：术语中英对照

| 中文 | English |
|:---|:---|
| 领域驱动设计 | Domain-Driven Design（DDD） |
| 领域 / 子域 | Domain / Subdomain |
| 限界上下文 | Bounded Context |
| 上下文映射 | Context Mapping |
| 通用语言 | Ubiquitous Language |
| 聚合 / 聚合根 | Aggregate / Aggregate Root |
| 实体 / 值对象 | Entity / Value Object |
| 不变量 | Invariant |
| 领域服务 | Domain Service |
| 领域事件 | Domain Event |
| 仓储 | Repository |
| 应用服务 | Application Service |
| 防腐层 | Anti-Corruption Layer（ACL） |
| 事件风暴 | Event Storming |
| 绞杀者模式 | Strangler Fig Pattern |
| 命令查询职责分离 | CQRS |
| 事务性发件箱 | Transactional Outbox |

---

<p align="center">
  ← 返回 <a href="/">首页</a> · <a href="/05-sharing-playbook">分享演示手册</a>
</p>
