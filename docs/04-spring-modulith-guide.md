# 04 · Spring Modulith 模块化指南

> 与主示例（四层架构）对照阅读：[01 · DDD 四层架构快速指南](/01-ddd-quick-guide) 按**技术分层**组织代码，本模块按**业务能力**组织代码——同一个业务，两种切法。
> 建议先读完 [02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events) 和 [03 · 从需求到领域模型](/03-from-requirements-to-domain) 再进入本篇。

> 前三章我们看的是按技术角色切分：接口、应用、领域、基础设施。这一章换一个视角，按业务能力切分，也就是订单归订单、库存归库存、通知归通知。同一个电商下单场景，两种切法摆在一起，大家就能看清 DDD 的边界思想既可以用在类之间，也可以用在模块之间。

## 为什么需要模块化？

单体应用最大的敌人不是"单体"本身，而是**大泥球（Big Ball of Mud）**：
所有代码互相引用，改一处动全身，最后谁也不敢重构。

- **微服务**：物理隔离，边界硬，但运维成本高（分布式事务、网络抖动、链路排查）
- **模块化单体（Modulith）**：逻辑隔离，边界靠工具守护，运维还是单体的简单

Spring Modulith 就是后者的官方实现：**先按模块把单体内务整理好，将来真要拆微服务时，按模块切割即可**。

## 理论延伸：逻辑边界、最终一致性与架构演进

本节是通用架构理论，用于解释 Spring Modulith 的设计取舍；本仓库只实现了四层主示例与 Modulith 示例，没有实现微服务拆分。

### 1. 逻辑边界与物理边界

| 维度 | 逻辑边界（模块化单体） | 物理边界（微服务） |
|:---|:---|:---|
| 边界载体 | 包结构、编译期可见性、架构测试 | 进程、网络接口、独立部署 |
| 守护手段 | `ModularityTests#verifiesModularStructure` 等自动化校验 | 服务契约、网关、独立数据库 |
| 跨边界调用成本 | 进程内方法调用或事件，低延迟 | 网络调用，需处理超时、重试、熔断 |
| 一致性处理 | 可在单库内做事务性发件箱，运维简单 | 通常接受最终一致，需要分布式事务补偿 |
| 组织前提 | 团队规模中等，希望先理清代码边界 | 团队按业务线独立交付与运维 |

边界的价值与是否拆进程无关：逻辑边界不清晰的系统，拆成微服务只会把"大泥球"变成"分布式大泥球"。

### 2. 从单体到微服务的演进路径

常见的渐进路径是：单体内先按业务能力划分模块并加边界测试 → 以模块化单体运行并验证模块间协作 → 仅对确实需要独立伸缩或独立发布的模块做进程拆分。拆分的触发条件应是明确的交付、伸缩或故障隔离需求，而不是"微服务更先进"。本仓库停在第二阶段：用 `order` / `inventory` / `notification` 展示模块边界与事件协作，不引入网络调用。

### 3. 一致性边界：强一致与最终一致

| 场景 | 一致性要求 | 实现方式 | 本仓库落点 |
|:---|:---|:---|:---|
| 订单总额与明细 | 强一致：同一聚合内不允许出现两个真相 | 单聚合内同步计算并持久化 | `Order` 构造函数用 `reduce(Money::add)` 算 `totalAmount` |
| 订单完成与扣库存 | 最终一致：订单提交后再扣库存，失败不回滚订单 | `AFTER_COMMIT` + 独立事务 + 异步监听 | `@ApplicationModuleListener` + `StockItem.decrease` |
| 订单完成与发通知 | 最终一致：通知不是订单成立的前提 | 异步事件订阅 | `OrderCompletedNotifier` |

**事务性发件箱（Transactional Outbox）**是跨边界可靠发布的通用模式：业务数据与"待投递事件"记录在同一个本地事务中提交，投递失败后凭记录重投，避免"业务提交成功但事件丢失"或"事件发出但业务回滚"。Spring Modulith 的 `EVENT_PUBLICATION` 表就是这一模式的框架化实现。

需要明确投递语义：注册表保证的是**至少一次（at-least-once）**投递，不保证**恰好一次（exactly-once）**。因此扣库存这类有副作用的监听器必须自带幂等控制（按事件 ID 去重或唯一约束）；[06 · 工程建议](/06-pitfalls-and-faq) 已注明本示例未实现幂等。

### 4. 并发与可靠性的三道防线

以下为参考材料中的团队实践建议，本仓库示例尚未实现对应机制：

| 防线 | 做法 | 解决的问题 |
|:---|:---|:---|
| 乐观锁 | 聚合根携带 `version`，保存时按 `id + version` 条件更新，影响行数为 0 则抛并发冲突 | 同一聚合的并发修改互相覆盖 |
| 唯一约束 | 数据库唯一索引兜底，不只在代码里判断"是否已存在" | 高并发下代码判重必然被穿透 |
| 幂等键 | 事件消费与接口重试携带幂等键，按事件 ID 或业务键去重 | 至少一次投递导致的重复副作用 |

本仓库主示例的 [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 没有 `version` 字段，`assertStatus` 与状态赋值也不是原子操作；Modulith 示例的 `EVENT_PUBLICATION` 只保证投递记录，不保证消费幂等。这两点已在 [06 · 工程建议](/06-pitfalls-and-faq) 中列为生产化前提。

### 5. 演进路径：不要跳过本地事件表

参考材料给出的可靠性演进顺序是：

1. **本地事务 + 本地事件表（outbox）**：业务数据与待投递事件在同一本地事务提交，这是所有后续方案的兜底；
2. **定时任务 / CDC 投递，消费端幂等**：在吞吐增长前先保证不丢、不重；
3. **量大了再换 MQ，确有需要再考虑 Saga**：分布式事务不应作为第一步。

本仓库 Modulith 示例停在第 1 步：`EVENT_PUBLICATION` 表对应本地事件表，投递由框架在事务提交后触发；第 2、3 步均未实现。

## 架构总览

```
com.xb.modulith                     ← 主类位置（应用根包）
│
├── order/          【订单模块】      根包 = 公共 API
│   ├── OrderController             REST 入口
│   ├── OrderManagement             用例门面（place / complete）
│   ├── OrderCompleted              公共领域事件（record）
│   ├── OrderDetails                公共 DTO
│   └── internal/                   内部实现（对外隐藏）
│       ├── Order                   JPA 聚合根（registerEvent 发布事件）
│       ├── OrderStatus             状态枚举
│       └── OrderRepository         JPA 仓储
│
├── inventory/      【库存模块】
│   ├── OrderCompletedListener      @ApplicationModuleListener 扣库存
│   ├── InventoryQuery              公共查询门面
│   └── internal/
│       ├── StockItem               JPA 聚合（守护"不能扣成负数"）
│       └── StockRepository
│
└── notification/   【通知模块】
    └── OrderCompletedNotifier      @ApplicationModuleListener 发通知
```

一次"完成订单"的完整事件流：

```
   OrderManagement.complete(id)          ── 同步事务 ──
        │
        ▼
   Order.complete()                      状态 PLACED → COMPLETED
        │ registerEvent(OrderCompleted)   聚合根登记事件
        ▼
   repository.save(order)                Spring Data 自动发布事件
        │
   ──── 事务提交 ────                    EVENT_PUBLICATION 表记录
        │
        ▼ AFTER_COMMIT + REQUIRES_NEW + @Async（异步执行）
   ├── inventory：扣减库存（StockItem.decrease）
   └── notification：发送通知（日志演示）
```

## 两种组织方式对照

| 维度 | 主示例（四层架构） | 本模块（Spring Modulith） |
|------|-------------------|--------------------------|
| 切分依据 | 技术角色（接口/应用/领域/基础设施） | 业务能力（订单/库存/通知） |
| 包结构 | 每层一个 Maven 模块 | 每个业务一个包 = 应用模块 |
| 模块间通信 | 层间直接调用（application → domain） | 公共门面 + 领域事件 |
| 边界守护 | 依赖方向靠约定（Maven 依赖单向） | `verify()` 自动校验，违规即测试失败 |
| 适用场景 | 小项目快速起步，规则简单直观 | 业务多、团队多，需要防止互相侵入 |

> 两者不冲突：模块内部依然可以用四层思想（`internal` 里放聚合根就是领域层职责）。
> **先按业务切大块，再在大块内按技术切小块**，是常见组合。

```mermaid
flowchart LR
    subgraph BYLAYER["按技术分层（01 主示例）"]
        direction TB
        L1["interfaces"] --> L2["application"] --> L3["domain"] --> L4["infrastructure"]
    end
    subgraph BYBIZ["按业务能力（04 Modulith 示例）"]
        direction TB
        B1["order 模块<br/>Controller + 门面 + 聚合 + 仓储"] --> B2["inventory 模块<br/>监听器 + 库存聚合"]
        B1 --> B3["notification 模块<br/>通知监听器"]
    end
```

> 左边是第一章的四层架构，横着切：所有接口在一个 Maven 模块，所有应用服务在一个模块，所有领域对象在一个模块，业务变多以后，这些模块会越来越大。右边是本章的切法，竖着切：订单相关的 Controller、门面、聚合、仓储都在 order 包里，库存相关的都在 inventory 包里。两种切法不冲突，模块内部照样可以分出接口、应用、领域、基础设施的职责。项目小的时候左边更直观；业务线和团队多了以后，右边更容易防止互相侵入。

## 模块一览

| 模块 | 角色 | 公共 API（根包） | 内部实现（internal/） |
|------|------|------------------|----------------------|
| **order** | 事件发布方 | `OrderController`、`OrderManagement`、`OrderCompleted`、`OrderDetails` | `Order`、`OrderStatus`、`OrderRepository` |
| **inventory** | 事件消费方 | `OrderCompletedListener`、`InventoryQuery` | `StockItem`、`StockRepository` |
| **notification** | 纯观察者 | `OrderCompletedNotifier` | — |

```mermaid
flowchart TB
    subgraph O["order 订单模块"]
        direction TB
        OPUB["公共 API：OrderController / OrderManagement<br/>OrderCompleted / OrderDetails"]
        OINT["internal：Order / OrderStatus / OrderRepository"]
        OPUB --> OINT
    end
    subgraph I["inventory 库存模块"]
        direction TB
        IPUB["公共 API：OrderCompletedListener / InventoryQuery"]
        IINT["internal：StockItem / StockRepository"]
        IPUB --> IINT
    end
    subgraph N["notification 通知模块"]
        NPUB["OrderCompletedNotifier"]
    end
    OPUB == "发布 OrderCompleted" ==> IPUB
    OPUB == "发布 OrderCompleted" ==> NPUB
    IPUB -. "查询走公共门面" .-> OPUB
```

> 这张图里每个业务模块都分成两层：根包是公共 API，internal 是藏起来的内部实现。订单模块通过 OrderCompleted 事件通知库存和通知模块，所以发布方不需要知道谁在监听。跨模块如果需要同步查询，就走公共门面，例如 InventoryQuery，不允许伸手进别人的 internal。Spring Modulith 的 verify 方法会把这条规则变成一条自动化测试，谁越界谁红灯。

## 核心概念

### 1. 应用模块：主类包下的直接子包

无需任何注解声明，`ModulithApplication` 所在包的**每个直接子包**自动成为一个应用模块。

### 2. 根包 = 公共 API，internal/ = 内部实现

- 模块**根包**中的类型默认对外可见（Controller、门面服务、事件）
- **internal/ 子包**中的类型对外隐藏：其他模块引用它 → `verify()` 失败
- 想读别人的数据？敲正门（公共门面），不要伸手进 internal 抽屉

### 3. @ApplicationModuleListener：组合注解

```java
@ApplicationModuleListener   // 事件监听 + AFTER_COMMIT（主事务提交后）
void on(OrderCompleted event) // + REQUIRES_NEW（独立新事务）+ @Async（异步执行）
```

> 以 [IntegrationTests.java](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java) 的 2026-10-15 修正说明为准：该注解等价于 `@Async` + `@Transactional(REQUIRES_NEW)` + `@TransactionalEventListener(AFTER_COMMIT)`，监听器在**异步线程**中执行。

为什么这么设计？订单事务成功提交前，扣库存毫无意义；而扣库存失败也不该回滚订单——失败的投递由事件注册表兜底。

> 这个注解是整套 Modulith 示例最关键的一行。它同时做了几件事：监听 OrderCompleted 事件、等订单事务真正提交后才触发、在独立的新事务里执行、并且是异步的。所以订单没提交成功时不会误扣库存，扣库存失败也不会把已经提交的订单回滚掉；未完成投递由 EVENT_PUBLICATION 表记录，重启后自动重投。正因为是异步的，现场演示完成订单后要稍等一下再查库存，集成测试里也用了 5 秒有界轮询。

### 4. 事件发布注册表（Event Publication Registry）

引入 `spring-modulith-starter-jpa` 后，每次事件发布都会记录到 `EVENT_PUBLICATION` 表：
消费成功 → 标记完成；消费失败/应用崩溃 → 记录保留，**重启后自动重新投递**。
这就是"本地事务 + 事件"的最终一致性（事务性发件箱 Transactional Outbox 思想的框架化实现）。

> 对照主示例的教学缺口：那边 `Order.popEvents()` 收集了领域事件却无人发布；
> 这边 `AbstractAggregateRoot.registerEvent()` + 注册表补全了"事件从产生到可靠送达"的完整链路。

```mermaid
sequenceDiagram
    autonumber
    participant C as Controller
    participant M as OrderManagement
    participant O as Order
    participant DB as H2 + EVENT_PUBLICATION
    participant INV as inventory 监听器
    participant NOT as notification 监听器

    C->>M: POST /api/orders/1/complete
    M->>O: complete()
    O->>O: 断言 PLACED，改为 COMPLETED
    O->>O: registerEvent(OrderCompleted)
    M->>DB: save(order)
    DB->>DB: 提交事务，写 EVENT_PUBLICATION
    M-->>C: HTTP 200（监听器可能未执行完）
    DB -->> INV: AFTER_COMMIT + 异步投递
    INV->>DB: StockItem.decrease(quantity)
    DB -->> NOT: AFTER_COMMIT + 异步投递
    NOT->>NOT: 打印通知日志
    INV-->>DB: 标记投递完成
```

> 强调一次：`complete()` 返回不代表库存已经扣完。监听器是异步执行，现场查 H2 控制台时若还没变化，刷新一次即可；[IntegrationTests.java](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java) 也采用 5 秒有界轮询等待最终一致。

## 三个演示点

### 演示点 ①：模块边界验证 —— [ModularityTests.java](../modulith/src/test/java/com/xb/modulith/ModularityTests.java)

```java
ApplicationModules modules = ApplicationModules.of(ModulithApplication.class);

@Test
void verifiesModularStructure() {
    modules.verify();   // 任何越界引用立即失败
}
```

试一试：在 `inventory` 的监听器里 import `com.xb.modulith.order.internal.Order`，
再跑这个测试——它会明确告诉你哪个包违规引用了哪个模块。
架构约束从"口头约定"变成"CI 里的红灯"。

> 这三个演示点分别对应架构约束的三个层次。第一个演示点是边界守护，我们把 verify 放进测试，等于把"不许跨模块碰 internal"从口头约定变成 CI 里的红灯，现场甚至可以故意加一行 import 让大家看它怎么报错。

### 演示点 ②：模块切片测试 —— [OrderModuleTests.java](../modulith/src/test/java/com/xb/modulith/order/OrderModuleTests.java)

```java
@ApplicationModuleTest              // 只引导 order 模块
class OrderModuleTests {

    @Test
    void publishesOrderCompletedEventOnCompletion(@Autowired PublishedEvents events) {
        Long orderId = orderManagement.place("SKU-001", 2);
        orderManagement.complete(orderId);

        assertThat(events.ofType(OrderCompleted.class)
                .matching(event -> event.orderId().equals(orderId)))
                .hasSize(1);        // 框架帮我们捕获并断言领域事件
    }
}
```

inventory / notification 的监听器**不会**被启动——测"订单发事件"，不需要真的扣库存。

> 第二个演示点是模块切片测试，@ApplicationModuleTest 只引导 order 模块，框架还会用 PublishedEvents 帮我们捕获并断言 OrderCompleted 恰好发了一次。这样测"订单会不会发事件"的时候，不需要把库存和通知模块一起拉起来，测试更快也更隔离。

### 演示点 ③：全流程集成 —— [IntegrationTests.java](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java)

```java
Long orderId = orders.place("SKU-001", 3);
int before = inventory.currentAmount("SKU-001");
orders.complete(orderId);
// @ApplicationModuleListener 是异步执行，不能紧跟断言；测试用 5 秒有界轮询等待最终一致
long deadline = System.currentTimeMillis() + 5000;
while (inventory.currentAmount("SKU-001") == before && System.currentTimeMillis() < deadline) {
    Thread.sleep(50);
}
assertThat(inventory.currentAmount("SKU-001")).isEqualTo(before - 3);
```

> **重要修正（2026-10-15）**：`@ApplicationModuleListener` 的语义是 `@Async` + `@Transactional(REQUIRES_NEW)` + `@TransactionalEventListener(AFTER_COMMIT)`，即**异步执行**。因此 `complete()` 返回时不能假定库存已扣完；集成测试用有界轮询等待最终一致，而不是立即断言。详情见 `IntegrationTests.java` 顶部修正说明。

> 第三个演示点是全链路集成，下单、完成、扣库存一次跑通。这里有个真实的踩坑值得讲：早期测试在 complete 之后立刻断言库存，结果不稳定。根因就是监听器是异步的，而不是同步的。2026 年 10 月已经修正为 5 秒有界轮询，每 50 毫秒检查一次。这个坑也提醒我们，写异步事件驱动的测试时，必须先确认执行语义，再决定怎么断言。

## 快速启动

```bash
# 前置：JDK 21+、Maven 3.9+（与主示例相同）
mvn -pl modulith spring-boot:run
# 启动后跑在 8081 端口（与主示例 8080 互不冲突）
```

验证事件链路：

```bash
# 1. 下单（返回订单 ID，如 1）
curl -X POST http://localhost:8081/api/orders \
  -H "Content-Type: application/json" \
  -d '{"productCode":"SKU-001","quantity":3}'

# 2. 完成订单 → 触发 OrderCompleted 事件 → 扣库存 + 发通知
curl -X POST http://localhost:8081/api/orders/1/complete

# 3. 查订单
curl http://localhost:8081/api/orders/1
# → {"id":1,"productCode":"SKU-001","quantity":3,"status":"COMPLETED"}

# 4. 查库存（公共查询门面演示：REST 之外，模块间也走正门）
#    打开 http://localhost:8081/h2-console（JDBC URL: jdbc:h2:mem:modulith）
#    SELECT * FROM STOCK_ITEM;      → SKU-001 的 AMOUNT 从 100 变 97
#    SELECT * FROM EVENT_PUBLICATION; → 看到已完成投递的事件记录
```

## 知识点速查

| 概念 | 对应代码 | 说明 |
|------|----------|------|
| **应用模块** | `order` / `inventory` / `notification` | 主类包的直接子包，零注解声明 |
| **公共 API** | `OrderManagement`、`InventoryQuery` | 模块根包类型，对外可见 |
| **内部实现** | `order.internal.Order` | internal 包类型，跨模块引用即违规 |
| **模块边界验证** | `ModularityTests#verifiesModularStructure` | `verify()` 让架构违规 = 测试失败 |
| **聚合根事件** | `Order#complete()` → `registerEvent(...)` | save() 时由 Spring Data 自动发布 |
| **模块事件监听** | `OrderCompletedListener` | `@ApplicationModuleListener` 三合一 |
| **事件发布注册表** | `EVENT_PUBLICATION` 表 | 失败投递自动重试（发件箱模式） |
| **模块切片测试** | `OrderModuleTests` | `@ApplicationModuleTest` 只引导单模块 |
| **文档生成** | `ModularityTests#writesDocumentation` | `Documenter` 输出 PlantUML 模块图 |

## 常见问题

**Q1：inventory 能直接调 order 的 OrderManagement 吗？**
能——`OrderManagement` 在 order 根包，是公共 API。本示例选择事件，是因为扣库存允许最终一致；
若需要同步拿到结果（如"下单时就要校验库存"），直接调门面更合适。

**Q2：扣库存时应用崩了，事件会丢吗？**
不会。`EVENT_PUBLICATION` 表记录了未完成的投递，重启后自动重投。
只有所有监听器都成功，记录才会标记完成。

**Q3：为什么 Controller 能引用 internal 的类，inventory 却不能？**
`OrderController` 和 `Order` 同属 order 模块（模块内自由引用）；
跨模块引用才受边界约束。**"家规管家人，不管外人"**。

**Q4：模块多了以后还能再分层吗？**
可以。模块内照样可以按 controller/service/repository 组织，
`internal/` 只是"这层防护墙从模块边界外移到了模块内"。

---

<p align="center">
  ← 返回 <a href="/">首页</a> · 上一篇 <a href="/03-from-requirements-to-domain">03 · 从需求到领域模型</a> · 下一篇 <a href="/05-sharing-playbook">05 · 分享演示手册</a>
</p>
