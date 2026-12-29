# 04 · 循序渐进：从需求到领域模型

> 前面三篇是"读代码"，这一篇换到"写代码"的视角：拿到一句业务需求，如何一步步长出聚合根、值对象、状态机、领域事件和应用服务。
> 贯穿案例选仓库里已经落地的「订单退款」流程，每一步都对应可查的真实代码。

## 五步法总览

| 步骤 | 要回答的问题 | 产物 | 本仓库对应代码 |
|:---|:---|:---|:---|
| 1 | 业务用哪些词？ | 统一语言 | `OrderStatus` 枚举值、`Order` 方法名 |
| 2 | 哪些对象必须一起变？ | 聚合边界 | `Order` / `OrderItem` |
| 3 | 什么状态算合法？ | 状态机与不变量 | `OrderStatus.canTransitTo` |
| 4 | 哪些规则属于单个聚合，哪些跨聚合？ | 领域服务与事件 | `OrderDomainService`、`OrderPaidEvent` |
| 5 | 用例怎么编排、错误怎么返回？ | 应用服务 + 接口层 | `OrderAppService`、`GlobalExceptionHandler` |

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

## 第 2 步：划聚合边界

核心问题不是"建几张表"，而是**哪些对象必须在同一个事务里保持一致**。

- `Order` 与 `OrderItem`：`totalAmount` 是 `Order` 的冗余字段，由明细 `reduce(Money::add)` 算出。明细变化而总额不变，就是数据不一致。因此二者同属一个聚合，`Order` 是唯一入口。
- `Address`、`Money`：没有身份标识，只描述值，做成不可变值对象；`Address.withDetail()` 修改详情时返回新实例。
- 库存：扣减库存要守护"不能扣成负数"，但它与订单总额不在同一个一致性边界，因此本仓库把它放到 modulith 示例的 `inventory` 模块中独立管理。

落到代码上，[Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 用 `Collections.unmodifiableList(items)` 阻止外部改列表，没有给 `OrderItem` 建独立仓储。

> **边界提醒**：`unmodifiableList` 只锁住列表结构，不阻止拿到 `OrderItem` 引用后调用其公开的 `quantity()` 等方法；`OrderItem` 目前没有提供修改数量的方法，所以这条约束靠"不暴露写方法"维持。若将来增加改数量的需求，入口必须放在 `Order` 上并同步重算 `totalAmount`。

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

但主示例的 `popEvents()` 在生产代码中没有调用方，事件只被收集、未发布。这是刻意保留的教学缺口；[Spring Modulith 示例](/02-spring-modulith-guide) 用 `AbstractAggregateRoot.registerEvent()` + `EVENT_PUBLICATION` 表补齐了发布与可靠投递。

> **动手练习 2**：在 `OrderAppService.payOrder()` 中 `save()` 之后调用 `order.popEvents()`，交给 `ApplicationEventPublisher` 发布，并写一个 `@EventListener` 记录日志。做完后回看：为什么发布动作放在 `application` 而不是 `domain`？因为 `domain` 不应该依赖 Spring 的事件发布器。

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

## 回顾：什么时候该用 DDD

DDD 的代价是更多类、更多间接层。以下情况收益明显：

- 业务规则复杂且有生命周期（订单、结算、工单），规则需要反复被复用与测试；
- 多个上下文共享同一个词但含义不同，需要明确边界；
- 团队希望在 CI 中用测试守住架构约束（参见 [02 · ModularityTests](/02-spring-modulith-guide)）。

以下情况不必硬套：增删改查为主、规则极少、生命周期很短的后台表单。

> 下一站：[02 · Spring Modulith](/02-spring-modulith-guide) —— 当业务模块变多，如何从"技术分层"过渡到"按业务能力切分"。
