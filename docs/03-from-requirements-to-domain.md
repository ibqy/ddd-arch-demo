# 03 · 循序渐进：从需求到领域模型

> 前面两篇是"读代码"，这一篇换到"写代码"的视角：拿到一句业务需求，如何一步步长出聚合根、值对象、状态机、领域事件和应用服务。
> 贯穿案例选仓库里已经落地的「订单退款」流程，每一步都对应可查的真实代码。

> 前面我们是在拆一份现成代码，这一章反过来，假设需求刚放到桌上，我们怎么一步步把它写成领域模型。我用仓库里已经落地的退款流程做例子，因为它的规则足够典型：有状态限制、有重复申请的约束、还要跨应用层和接口层。这五步走完，大家以后拿到新需求就可以照着推一遍。

## 战略设计：从业务边界到模型边界

五步法解决的是"单个模型怎么建"，战略设计解决的是"该建几个模型、各自管到哪"。以下为 DDD 通用理论，与仓库实现的对照已分开标注。

### 1. 子域：按业务价值分配建模投入

| 子域类型 | 定义 | 投入策略 | 本仓库教学对照 |
|:---|:---|:---|:---|
| 核心域 | 决定产品竞争力的业务规则所在 | 自研、精细建模、重点测试 | 订单与退款规则（状态机、不变量） |
| 支撑域 | 为核心域提供支撑，规则相对专用 | 适度建模，可复用成熟方案 | 库存扣减 |
| 通用域 | 行业通用能力，无差异化 | 优先采购或复用现成组件 | 通知发送 |

> 上表右列是按示例场景做的教学归类，不是仓库作者的正式子域划分。

### 2. 限界上下文：模型与术语的生效范围

**限界上下文（Bounded Context）**为模型和通用语言划出显式边界：同一个词在不同上下文里可以指代不同概念，不必强行统一成一个"大而全"的对象。例如"订单"在销售上下文关注金额与支付状态，在履约上下文关注拣货与发货进度（此例为通用理论说明，非本仓库代码事实）。

本仓库主示例只有一个订单上下文；[04 · Spring Modulith](/04-spring-modulith-guide) 的 `order` / `inventory` / `notification` 三个业务模块展示了按业务能力切分边界的雏形。需要说明的是，严格意义的限界上下文通常还包含独立模型、独立团队与显式接口契约，本仓库的模块切分尚未覆盖这些组织维度。

### 3. 上下文映射：边界之间如何协作

| 映射模式 | 理论含义 | 使用建议（参考材料） | 本仓库对应 |
|:---|:---|:---|:---|
| 防腐层（ACL） | 在下游建立翻译层，隔离上游模型，避免外部概念污染本上下文 | 跨团队首选，必做 | 未实现 |
| 独立发布 / 发布-订阅 | 上游发布事件，各下游自行订阅，各走各的 | 异步场景使用 | `order` 发布 `OrderCompleted`，`inventory` / `notification` 监听 |
| 开放主机服务 / 公共门面 | 上游提供显式 API，消费者通过正门查询或调用 | 需要同步拿结果时使用 | `OrderManagement`、`InventoryQuery` |
| 共享内核 | 双方共用一小块模型并保持同步演进 | 慎用，只放值对象和枚举 | 未实现 |
| 客户-供应商 | 下游提需求，上游排期实现 | 由组织关系决定，不必硬改 | 未体现 |
| 遵奉者 | 下游完全照上游模型使用 | 仅在上游是行业标准时用（如支付网关） | 未体现 |

参考材料的经验是：五种关系里实际高频使用的是防腐层、领域事件与公共门面三类；跨团队协作时防腐层的优先级最高，因为模型中混入外部概念的成本会在后续每次变更中反复支付。

### 4. 通用语言与模型漂移

通用语言要求需求文档、代码、测试与 API 使用同一组词。第 1 步的"名词/动词对照表"就是这个约束的落地方式：词对不上，就说明模型已经开始漂移。模型漂移的代价不会在建类当天出现，而是在每次需求变更时表现为"改动范围远超预期"。

### 5. 事件风暴：90 分钟划出上下文候选

以下为参考材料中的团队工作坊方法，属于协作流程建议，不是本仓库的代码事实。

| 顺序 | 贴什么 | 颜色 | 要回答的问题 |
|:---|:---|:---|:---|
| 1 | 领域事件（过去式） | 橙色 | 业务过程中发生了哪些不可撤销的事实？如"订单已提交""库存已锁定" |
| 2 | 命令 | 蓝色 | 哪些动作触发了这些事件？ |
| 3 | 聚合 | 黄色 | 命令作用在哪些对象上，谁负责守住不变量？ |
| 4 | 策略 / 读模型 | 绿色 / 紫色 | 哪些规则是自动执行的，哪些视图需要被查询？ |
| 5 | 圈出强关联的聚合 | — | 圈出来的就是**限界上下文的候选** |

事件风暴的产出物是一面贴满便利贴的墙，而不是一份文档；拍照留存即成为团队共识。它与本页五步法的关系是：**事件风暴解决战略层的边界划分，五步法解决单个上下文内的模型落地**。

## 五步法总览

| 步骤 | 要回答的问题 | 产物 | 本仓库对应代码 |
|:---|:---|:---|:---|
| 1 | 业务用哪些词？ | 统一语言 | `OrderStatus` 枚举值、`Order` 方法名 |
| 2 | 哪些对象必须一起变？ | 聚合边界 | `Order` / `OrderItem` |
| 3 | 什么状态算合法？ | 状态机与不变量 | `OrderStatus.canTransitTo` |
| 4 | 哪些规则属于单个聚合，哪些跨聚合？ | 领域服务与事件 | `OrderDomainService`、`OrderPaidEvent` |
| 5 | 用例怎么编排、错误怎么返回？ | 应用服务 + 接口层 | `OrderAppService`、`GlobalExceptionHandler` |

```mermaid
flowchart TB
    S1["1. 提炼统一语言<br/>名词 / 动词"] --> S2["2. 划聚合边界<br/>哪些对象一起变"]
    S2 --> S3["3. 定义状态机<br/>合法流转与不变量"]
    S3 --> S4["4. 分配规则归属<br/>聚合根 / 领域服务 / 事件"]
    S4 --> S5["5. 编排用例<br/>应用服务 + 接口层"]
    S5 -. "新需求 → 回到第 1 步" .-> S1
```

> 这五步不是瀑布式的仪式，而是每次做需求时脑子里依次过一遍的问题。第一步先统一语言，第二步决定哪些对象必须绑在一个一致性边界里，第三步把合法状态写成规则，第四步判断规则放在聚合根还是领域服务，最后一步才是编排用例和返回错误。顺序反过来做，往往一上来就先设计表和 Controller，业务规则就被挤到各处了。

## 第 1 步：从需求里提炼统一语言

原始需求（示意）：

> 用户下单并支付后，可以申请退款；退款中不能重复申请；退款完成后订单结束。已签收的订单不能取消。

不要把这句话直接翻译成 Controller，先列出名词与动词：

| 类型 | 词 | 代码落点 |
|:---|:---|:---|
| 名词（业务对象） | 订单、订单项、金额、收货地址 | `Order`、`OrderItem`、`Money`、`Address` |
| 名词（状态） | 已创建、已支付、已发货、已签收、退款中、已退款、已取消 | [OrderStatus](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java) 的 7 个枚举值 |
| 动词（业务行为） | 支付、发货、签收、取消、申请退款、完成退款 | `Order` 的 `pay()` / `ship()` / `deliver()` / `cancel()` / `requestRefund()` / `completeRefund()` |

**判断标准**：如果需求文档里的词和代码里的类名、方法名对不上，领域模型已经开始漂移。

> 第一步我建议大家先别急着建类，把需求里的名词和动词抄成两列。名词里有"订单""金额""收货地址"，它们分别落成了 Order、Money、Address；名词里还有"退款中""已退款"，它们不是普通字符串，而是 OrderStatus 的枚举值。动词里有"申请退款""完成退款"，它们就应该是 Order 上的方法。当产品说的词和代码里的名字一一对应，需求评审和代码评审才不会各说各话。

## 第 2 步：划聚合边界

核心问题不是"建几张表"，而是**哪些对象必须在同一个事务里保持一致**。

- `Order` 与 `OrderItem`：`totalAmount` 是 `Order` 的冗余字段，由明细 `reduce(Money::add)` 算出。明细变化而总额不变，就是数据不一致。因此二者同属一个聚合，`Order` 是唯一入口。
- `Address`、`Money`：没有身份标识，只描述值，做成不可变值对象；`Address.withDetail()` 修改详情时返回新实例。
- 库存：扣减库存要守护"不能扣成负数"，但它与订单总额不在同一个一致性边界，因此本仓库把它放到 modulith 示例的 `inventory` 模块中独立管理。

落到代码上，[Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 用 `Collections.unmodifiableList(items)` 阻止外部改列表，没有给 `OrderItem` 建独立仓储。

> **边界提醒**：`unmodifiableList` 只锁住列表结构，不阻止拿到 `OrderItem` 引用后调用其公开的 `quantity()` 等方法；`OrderItem` 目前没有提供修改数量的方法，所以这条约束靠"不暴露写方法"维持。若将来增加改数量的需求，入口必须放在 `Order` 上并同步重算 `totalAmount`。

> 第二步划边界的时候，问的不是"要建几张表"，而是"哪几个对象必须同时保持一致"。订单和订单项必须一起变，因为总额是从明细算出来的，明细改了总额不改就是脏数据，所以它们属于同一个聚合，Order 是唯一入口。地址与金额只是描述性的值，没有身份，做成不可变值对象。库存虽然也和下单有关，但它要保证的是"不能扣成负数"，跟订单总额不是同一个一致性边界，所以仓库把它放到了 Modulith 示例的 inventory 模块里独立管理。

## 第 3 步：把不变量写进状态机

不要在每个 Service 里散落 `if (status == ...)`，先把允许的状态流转集中声明：

```java
public boolean canTransitTo(OrderStatus target) {
    return switch (this) {
        case CREATED   -> target == PAID || target == CANCELLED;
        case PAID      -> target == SHIPPED || target == REFUNDING;
        case SHIPPED   -> target == DELIVERED || target == REFUNDING;
        case DELIVERED -> false;
        case CANCELLED -> false;
        case REFUNDING -> target == REFUNDED || target == SHIPPED;
        case REFUNDED  -> false;
    };
}
```

然后在聚合根里用两种守卫调用它：

- `assertStatus(expected)`：起点唯一，如 `pay()` 只允许 `CREATED`，`cancel()` 只允许 `CREATED`。
- `transitTo(target)`：起点不唯一，如 `requestRefund()` 允许 `PAID` 或 `SHIPPED`，直接委托 `canTransitTo`。

非法流转抛 `IllegalStateException`，由接口层的 [GlobalExceptionHandler](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/GlobalExceptionHandler.java) 统一映射成 HTTP 409。领域层只说"状态不合法"，不决定状态码。

> **动手练习 1**：新增一条规则"已签收 7 天内可申请退款"。先改 `OrderStatus` 的流转声明，再补 `OrderTest` 用例；你会立刻发现现有 `Order.createdAt` 已存在，规则可以放在 `requestRefund()` 里判断时间差。这一步不需要碰 Controller 和 DTO。

> 第三步的重点是别把状态判断散出去。团队里一旦出现五六个地方都在写 if status 等于某个值，改一条退款规则就要翻遍全仓库。现在规则集中在 OrderStatus.canTransitTo 这一个 switch 表达式里，聚合根通过 assertStatus 或 transitTo 调用它。非法流转统一抛 IllegalStateException，至于这个异常最后变成 HTTP 409，那是接口层的事，领域层不关心协议。

## 第 4 步：区分聚合内规则与跨聚合协作

划分标准：

| 规则涉及范围 | 放哪里 | 本仓库例子 |
|:---|:---|:---|
| 单个 `Order` 内部 | 聚合根方法 | `pay()`、`requestRefund()` |
| 多个聚合或不属于任一实体 | 领域服务 | [OrderDomainService](../domain/src/main/java/com/xb/ddd/domain/service/OrderDomainService.java) |
| 用例编排、事务、DTO 转换 | 应用服务 | `OrderAppService` |

当前 [OrderDomainService](../domain/src/main/java/com/xb/ddd/domain/service/OrderDomainService.java) 的 `requestRefund(Order)` 与 `completeRefund(Order)` 只是转发给 `order`：因为示例里还没有"支付聚合"。等需求变成"退款金额不能超过已支付金额"，就需要同时读取支付信息，这时领域服务才真正承担跨聚合编排。

**领域事件**记录"已经发生的事实"，供下游解耦：

- `Order` 构造时登记 `OrderCreatedEvent(orderId, userId, totalAmount)`；
- `pay()` 成功后登记 `OrderPaidEvent(orderId, paidAmount)`；
- 事件基类 [OrderEvent](../domain/src/main/java/com/xb/ddd/domain/event/OrderEvent.java) 自动记录 `occurredAt`。

但主示例的 `popEvents()` 在生产代码中没有调用方，事件只被收集、未发布。这是刻意保留的教学缺口；[Spring Modulith 示例](/04-spring-modulith-guide) 用 `AbstractAggregateRoot.registerEvent()` + `EVENT_PUBLICATION` 表补齐了发布与可靠投递。

> **动手练习 2**：在 `OrderAppService.payOrder()` 中 `save()` 之后调用 `order.popEvents()`，交给 `ApplicationEventPublisher` 发布，并写一个 `@EventListener` 记录日志。做完后回看：为什么发布动作放在 `application` 而不是 `domain`？因为 `domain` 不应该依赖 Spring 的事件发布器。

> 第四步判断规则归属。现在退款只涉及 Order 一个聚合，所以 OrderDomainService 只是转发；如果后面加了支付聚合，需要校验"退款金额不能超过已支付金额"，领域服务就真正要同时协调订单和支付两个对象。领域事件则用来表达"已经发生的事实"，比如支付成功登记 OrderPaidEvent，让下游去发通知、记流水，发布方不需要认识这些下游。

## 第 5 步：应用服务编排，接口层做协议适配

[OrderAppService](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) 的 `requestRefund(Long id)` 是标准四步：

```java
@Transactional
public void requestRefund(Long id) {
    Order order = orderRepository.findById(id)
        .orElseThrow(() -> new BizException(404, "订单不存在"));   // 1. 加载聚合
    orderDomainService.requestRefund(order);                       // 2. 委托领域逻辑
    orderRepository.save(order);                                  // 3. 持久化
}                                                                  // 4. @Transactional 提交
```

接口层的 [OrderController](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) 只暴露 `POST /api/orders/{id}/refund` 与 `POST /api/orders/{id}/refund/complete`，返回字符串 `"ok"`；异常映射交给 `GlobalExceptionHandler`：

| 异常 | 抛出位置 | HTTP 响应 |
|:---|:---|:---|
| `BizException(404, "订单不存在")` | `OrderAppService` 各方法 | 400，body 含 `code` / `message` / `time` |
| `IllegalStateException` | `Order` 状态守卫 | 409，body 含 `code: 409` / `message` / `time` |

> **边界提醒**：`BizException` 携带 `404` 错误码，但 `GlobalExceptionHandler.handleBizException` 统一返回 HTTP 400。这是当前实现的行为，不是 HTTP 规范上的 404；分享时若被问到，可以直接指出这个设计取舍。

```mermaid
sequenceDiagram
    autonumber
    actor Client as 客户端
    participant C as Controller
    participant A as AppService
    participant D as DomainSvc
    participant O as Order
    participant R as Repository

    Client->>C: POST /api/orders/1/refund
    C->>A: requestRefund(1)
    A->>R: findById(1)
    alt 订单不存在
        R-->>A: Optional.empty()
        A-->>Client: BizException(404) → HTTP 400
    else 订单存在
        R-->>A: Order
        A->>D: requestRefund(order)
        D->>O: requestRefund()
        O->>O: transitTo(REFUNDING)
        alt 状态不合法
            O-->>Client: IllegalStateException → HTTP 409
        else 状态合法
            O-->>D: status = REFUNDING
            A->>R: save(order)
            A-->>C: 返回
            C-->>Client: HTTP 200 ok
        end
    end
```

```mermaid
flowchart TD
    REQ["HTTP 请求进入 OrderController"] --> V{"@Valid 校验通过?"}
    V -- 否 --> E400A["校验异常 → HTTP 400"]
    V -- 是 --> APP["OrderAppService 执行用例"]
    APP --> B{"找不到订单?"}
    B -- 是 --> E400B["BizException(404) → HTTP 400"]
    B -- 否 --> DOM["Order 状态守卫"]
    DOM --> S{"canTransitTo / assertStatus 通过?"}
    S -- 否 --> E409["IllegalStateException → HTTP 409"]
    S -- 是 --> OK["持久化成功 → HTTP 200"]
```

> 第五步把用例拼起来，时序图里能看到完整路径。应用服务先按 ID 加载聚合，找不到就抛 BizException，交给全局异常处理器变成 400；找到后委托领域服务，领域服务再让 Order 自己校验状态机；状态不合法就抛 IllegalStateException，被映射成 409；一切合法才保存并返回 ok。这里我想特意提一句实现取舍：BizException 里的业务码写的是 404，但处理器统一返回 HTTP 400，这是当前代码的行为，不是标准 REST 的 404，分享时被问到可以直接说明。

## 回顾：什么时候该用 DDD

DDD 的代价是更多类、更多间接层。以下情况收益明显：

- 业务规则复杂且有生命周期（订单、结算、工单），规则需要反复被复用与测试；
- 多个上下文共享同一个词但含义不同，需要明确边界；
- 团队希望在 CI 中用测试守住架构约束（参见 [04 · ModularityTests](/04-spring-modulith-guide)）。

以下情况不必硬套：增删改查为主、规则极少、生命周期很短的后台表单。

判断收益的四个经验维度（通用理论，非本仓库代码事实）：业务规则是否随时间和状态变化；不变量是否需要跨多个对象保持一致；同一术语是否在不同团队有不同含义；规则是否值得用纯单元测试长期守护。四项命中越多，DDD 的建模成本越容易收回。

常见误区快问快答（参考材料整理，澄清内容按本仓库事实校正）：

| 误解 | 澄清 |
|:---|:---|
| DDD 等于四层架构 | 四层只是承载方式；没有通用语言与不变量约束，分四层仍是 CRUD |
| DDD 等于微服务 | DDD 是建模方法，微服务是部署形态；单体内同样可以落地 DDD，本仓库就是例证 |
| DDD 必须引入重型框架 | 战术模型可以先写成纯 Java 类；本仓库 `domain` 模块只依赖 `common`，仅在 Modulith 示例引入框架实现工程化 |
| 每张表都要有实体 | 表是存储细节，聚合才是模型；报表表可以直接走读模型 |
| 聚合越大越完整 | 聚合越小越好，大聚合带来锁竞争与内存膨胀，边界应围绕不变量划定 |
| 领域服务就是 Spring Service | 领域服务只放跨聚合规则、不碰数据库；用例编排属于应用服务，本仓库 `OrderDomainService` 当前仅转发 |
| 值对象没有 ID 不重要 | 值对象是把校验前移到类型上最省钱的重构，[Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 是现成范例 |
| 事件发出去就完事 | 必须同时解决可靠投递与消费幂等；本仓库 Modulith 示例解决了投递，幂等未实现 |
| 先建领域模型再对表 | 顺序是先模型、再设计存储；让表结构迁就模型，而不是相反 |
| DDD 能提升性能 | DDD 提升的是可维护性；性能靠索引、读模型与并发控制，不由 DDD 直接带来 |
| 全团队一起上 | 先选一个试点跑通再推广，不宜搞运动式重构 |

> 下一站：[04 · Spring Modulith](/04-spring-modulith-guide) —— 当业务模块变多，如何从"技术分层"过渡到"按业务能力切分"。
