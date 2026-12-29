# 02 · 聚合根、值对象与领域事件

> 结论先行：DDD 不是"分四层包"，而是**把业务规则关进领域对象里**。
> 四层只是外壳，聚合根才是内核。

> 上一章我们看了代码的依赖方向，这一章往里走一层，看业务规则到底写在什么地方。概念可以先放一边，大家直接看 Order 这个类：它不是一个装数据的袋子，而是订单全部规则的守门人。什么能改、什么不能改、改完要记什么事件，都由它自己决定。

## 战术设计全景：六个构建块

下表是 DDD 战术设计的通用构件定义，右列给出本仓库经源码核实的对应落点。

| 构建块 | 理论定义 | 关键特征 | 本仓库落点 |
|:---|:---|:---|:---|
| 实体（Entity） | 靠身份标识维持连续性的对象，属性变化后仍是同一个对象 | 有唯一 ID；允许状态变化 | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java)、[OrderItem](../domain/src/main/java/com/xb/ddd/domain/model/order/OrderItem.java) |
| 值对象（Value Object） | 只描述属性的对象，无身份标识 | 不可变；按属性判等；自校验 | [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java)、[Address](../domain/src/main/java/com/xb/ddd/domain/model/shared/Address.java) |
| 聚合（Aggregate） | 一组强关联对象的集合，作为一致性边界与持久化单位 | 只有一个聚合根；外部只能通过根修改 | `Order` 聚合根 + `OrderItem`，仓储按 `Order` 存取 |
| 领域服务（Domain Service） | 承载不属于单个实体的业务操作，常见于跨聚合规则 | 无状态；方法名表达业务动作 | [OrderDomainService](../domain/src/main/java/com/xb/ddd/domain/service/OrderDomainService.java)（当前仅转发） |
| 仓储（Repository） | 聚合的持久化契约，屏蔽存储技术 | 接口在领域层；按聚合根存取 | [OrderRepository](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java)、[InMemoryOrderRepository](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) |
| 领域事件（Domain Event） | 对领域内已发生事实的记录 | 过去式命名；不可变；含发生时间 | [OrderEvent](../domain/src/main/java/com/xb/ddd/domain/event/OrderEvent.java) 及两个子类（仅收集未发布） |

六个构建块围绕同一个目标分工：**值对象把校验前移到类型，聚合根守住不变量，领域服务处理跨聚合规则，仓储隔离存储，领域事件把事实传递给下游**。

## 1. 聚合根：一切业务规则的入口

[Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 是订单聚合的唯一入口，它守三件事：

| 职责 | 实现方式 |
|:---|:---|
| 保护内部集合不被外部篡改 | `Collections.unmodifiableList(items)` |
| 维护冗余字段一致性 | 构造时用 `reduce(Money::add)` 算出 `totalAmount` |
| 约束状态流转 | `assertStatus` / `transitTo` 双重守卫 |

```java
public Order(Long id, Long userId, Address address, List<OrderItem> items) {
    this.items = Collections.unmodifiableList(items);   // 外部无法改列表
    this.status = OrderStatus.CREATED;
    this.totalAmount = items.stream()                     // 金额由明细推导
        .map(OrderItem::subtotal)
        .reduce(Money.rmb(BigDecimal.ZERO), Money::add);
    this.domainEvents.add(new OrderCreatedEvent(this.id, this.userId, this.totalAmount));
}
```

关键点：`totalAmount` 是**冗余字段**。冗余不可怕，可怕的是有人绕过领域方法直接改它。
把计算放进构造函数与业务方法里，冗余就变成了"缓存"，而不是"另一个真相"。

**边界判断**：`OrderItem` 是聚合内的实体，没有独立仓储，外部只能通过 `Order` 访问它；`Order` 与 `OrderItem` 共享同一个生命周期与一致性边界（订单总金额必须在构造时与明细一致）。至于"商品库存"，本示例把它放在 modulith 的 `inventory` 模块中独立管理——库存与订单不是同一个一致性边界。

### 聚合设计原则（通用理论）

聚合不是"把几张表打包"，而是围绕**不变量（Invariant）**划出的边界。不变量指任何时刻都必须为真的业务约束，例如"订单总金额恒等于明细小计之和"。聚合设计有四条通用原则：

| 原则 | 理论含义 | 本仓库对照 |
|:---|:---|:---|
| 聚合根是唯一入口 | 外部只能通过聚合根修改内部对象，根负责校验不变量 | `Order` 用 `unmodifiableList(items)` 且不向 `OrderItem` 暴露写方法；[06](/06-pitfalls-and-faq) 记录了这条约束的边界 |
| 一致性边界即事务边界 | 同一聚合内的数据必须在一次操作中保持一致 | `totalAmount` 在 `Order` 构造时由明细推导，不存在"先存明细后改总额"的中间态 |
| 跨聚合以 ID 引用 | 聚合之间只持有对方 ID，不直接持有对象引用，避免大对象图与级联修改 | 本仓库只有订单一个聚合，`OrderItem` 属于聚合内实体；库存与订单分属不同模块，通过事件协作，未展示完整的跨聚合 ID 引用范式 |
| 一个事务尽量只改一个聚合 | 缩小锁范围与失败域，跨聚合一致性交给事件与最终一致 | 主示例一次用例只保存 `Order`；Modulith 示例的库存扣减在独立事务中异步执行 |

不变量的范围决定聚合大小：边界划得太大，并发修改互相阻塞；划得太小，跨聚合不变量无法在一次事务内保证。这是 DDD 建模中最需要权衡的决策。

### 仓储 ≠ DAO，聚合 ≠ 查询模型

参考材料强调两组容易混淆的职责划分，属于团队实践中的通用经验：

| 对照 | 仓储（Repository） | DAO / 读模型 |
|:---|:---|:---|
| 操作对象 | 聚合根，按聚合整体存取 | 数据表或查询结果集 |
| 职责 | 支撑业务规则执行与状态持久化 | 表 CRUD、列表页、报表、导出 |
| 接口位置 | 接口在 `domain`，实现在 `infrastructure` | 可直接放基础设施或独立查询模块 |

由此引出 **CQRS（命令查询职责分离）** 的实践原则：聚合只覆盖强一致边界、负责"改对"；列表、报表与导出走独立的读模型（直接 SQL / 宽表 / 搜索引擎），负责"查快"。不要为了"对象完整"把整张订单历史塞进聚合，否则内存与锁竞争都会成为瓶颈。

本仓库落点：[OrderRepository](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) 只声明 `save` 和 `findById`，是聚合存取口而非 DAO；本示例没有实现独立读模型或 CQRS 查询侧，这部分属于参考材料中的工程延伸。

```mermaid
classDiagram
    direction TB
    class Order {
        +Long id
        +Long userId
        +Address address
        +List~OrderItem~ items
        +OrderStatus status
        +Money totalAmount
        +pay()
        +ship()
        +deliver()
        +cancel()
        +requestRefund()
        +completeRefund()
        +popEvents() List~OrderEvent~
    }
    class OrderItem {
        +Integer seq
        +Long productId
        +Money unitPrice
        +int quantity
        +subtotal() Money
    }
    class Money {
        +BigDecimal amount
        +Currency currency
        +add(Money) Money
        +multiply(int) Money
    }
    class Address {
        +String province
        +String city
        +withDetail(String) Address
        +sameCity(String) bool
    }
    class OrderStatus {
        <<enumeration>>
        CREATED
        PAID
        SHIPPED
        DELIVERED
        CANCELLED
        REFUNDING
        REFUNDED
        +canTransitTo(OrderStatus) bool
    }
    class OrderEvent {
        <<abstract>>
        +LocalDateTime occurredAt
    }
    class OrderRepository {
        <<interface>>
        +save(Order)
        +findById(Long) Optional~Order~
    }
    Order *-- "1..*" OrderItem : 聚合内实体
    Order --> Address : 值对象
    Order --> Money : 值对象
    Order --> OrderStatus : 状态机
    Order ..> OrderEvent : 收集事件
    OrderRepository ..> Order : 按聚合根持久化
```

> 这张类图把整个订单聚合画在了一起。最中间是 Order 聚合根，它管着一组 OrderItem，同时持有 Address 和 Money 两个值对象，状态交给 OrderStatus 枚举来判断。请注意仓储接口 OrderRepository 的箭头指向 Order，而不是指向 OrderItem：外部只能按整个订单来存取，不存在"单独改一行订单项"的入口。虚线指向 OrderEvent，表示订单在自己内部收集事件，后面再看谁来发布。

## 2. 状态守卫：两种写法，两种语义

[Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 里同时存在两种校验：

```java
/** 精确匹配：只允许从 CREATED 出发 */
private void assertStatus(OrderStatus expected) {
    if (this.status != expected) {
        throw new IllegalStateException("当前状态 " + this.status + " 不能执行该操作，需要 " + expected);
    }
}

/** 多源流转：由目标状态决定是否允许 */
private void transitTo(OrderStatus target) {
    if (!this.status.canTransitTo(target)) {
        throw new IllegalStateException("当前状态 " + this.status + " 不能转换到 " + target);
    }
    this.status = target;
}
```

为什么需要两种？

| 方法 | 语义 | 适用 |
|:---|:---|:---|
| `assertStatus(expected)` | "必须正好是某个状态" | `pay()` 只能从 `CREATED` 出发 |
| `transitTo(target)` | "多个状态都能到目标" | `requestRefund()` 允许 `PAID` 或 `SHIPPED` |

流转规则集中在 [OrderStatus.canTransitTo](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java)：

```java
public boolean canTransitTo(OrderStatus target) {
    return switch (this) {
        case CREATED   -> target == PAID || target == CANCELLED;
        case PAID      -> target == SHIPPED || target == REFUNDING;
        case SHIPPED   -> target == DELIVERED || target == REFUNDING;
        case DELIVERED -> false;   // 终态
        case CANCELLED -> false;
        case REFUNDING -> target == REFUNDED || target == SHIPPED;
        case REFUNDED  -> false;
    };
}
```

用 `switch` 表达式而不是 `if-else` 链的好处：**编译器会强制你覆盖每个枚举值**，新增状态时不会漏。

按 `canTransitTo` 还原的完整流转表（`—` 表示不允许）：

| 当前状态 | 允许的目标状态 | 触发方法 |
|:---|:---|:---|
| `CREATED` | `PAID`、`CANCELLED` | `pay()`、`cancel()` |
| `PAID` | `SHIPPED`、`REFUNDING` | `ship()`、`requestRefund()` |
| `SHIPPED` | `DELIVERED`、`REFUNDING` | `deliver()`、`requestRefund()` |
| `REFUNDING` | `REFUNDED`、`SHIPPED` | `completeRefund()`、`ship()` |
| `DELIVERED` / `CANCELLED` / `REFUNDED` | 无（终态） | — |

注意 `assertStatus` 与 `transitTo` 两条路径并存：`pay()` / `ship()` / `deliver()` / `cancel()` / `changeAddress()` 用 `assertStatus` 精确匹配起点；`requestRefund()` / `completeRefund()` 用 `transitTo` 委托状态机判断。这也是为什么 `REFUNDING → SHIPPED` 在 `OrderStatus` 中允许，但 `Order` 并没有提供对应业务方法——状态机定义"允许什么"，聚合方法定义"提供什么操作"。

```mermaid
stateDiagram-v2
    direction TB
    [*] --> CREATED : new Order(...)
    CREATED --> PAID : pay()
    CREATED --> CANCELLED : cancel()
    PAID --> SHIPPED : ship()
    PAID --> REFUNDING : requestRefund()
    SHIPPED --> DELIVERED : deliver()
    SHIPPED --> REFUNDING : requestRefund()
    REFUNDING --> REFUNDED : completeRefund()
    REFUNDING --> SHIPPED : canTransitTo 允许（无业务方法）
    DELIVERED --> [*]
    CANCELLED --> [*]
    REFUNDED --> [*]
```

> 把刚才那张流转表换成状态图，会更直观。订单从 CREATED 出发，可以支付或者取消；支付之后可以发货或者申请退款；发货之后可以签收或者申请退款；退款中完成退款就到 REFUNDED。最下面三个终态不能再流转。这里我想强调一个细节：状态机引擎 `canTransitTo` 允许 REFUNDING 回到 SHIPPED，但 Order 类并没有提供这个方法，因为业务上暂时不需要。状态机定义的是"理论上允许什么"，聚合方法定义的是"系统实际提供什么操作"，两者并不冲突。用 Java 21 的 switch 表达式来写这张表，新增一个状态时编译器会强迫我们补齐每个分支，不会出现漏改的运行时问题。

## 3. 值对象：把校验前移到类型上

[Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 是一个教科书式的值对象：

```java
public final class Money {
    private final BigDecimal amount;
    private final Currency currency;

    private Money(BigDecimal amount, Currency currency) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("金额不能为负");
        }
        ...
    }

    public static Money rmb(BigDecimal amount) { ... }

    public Money add(Money other) {
        if (!this.currency.equals(other.currency)) {
            throw new IllegalArgumentException("币种不一致");
        }
        return new Money(this.amount.add(other.amount), this.currency);
    }
}
```

四个特征全都有：

| 特征 | 体现 |
|:---|:---|
| 不可变 | `final` 字段 + 私有构造 + 运算返回新对象 |
| 无 ID | 用属性判断相等 |
| 自校验 | 不能为负、币种必须一致 |
| 行为内聚 | `add` / `multiply` 而不是暴露 `BigDecimal` 让外部算 |

> 对比：如果 `Order` 里直接放 `BigDecimal totalAmount`，那么"不能为负""币种一致"这些规则会散落在每个调用点。

`equals` 里用 `amount.compareTo(...) == 0` 而不是 `equals`，因为 `1.0` 与 `1.00` 在 `BigDecimal.equals` 下不相等——这是金额比较最经典的坑。

> 值对象解决的是"primitive obsession"，也就是拿基本类型硬凑业务概念的问题。如果 Order 里直接放一个 BigDecimal totalAmount，那么"金额不能为负""币种必须一致""1.0 和 1.00 相等"这些规则就会散落到每个调用它的地方。现在把它们收进 Money 这个类，构造函数挡住负数，add 方法挡住币种不一致，equals 用 compareTo 按数值比较、hashCode 用 stripTrailingZeros 保持一致。任何代码只要拿到 Money 类型，就不用再操心这些校验。

## 4. 领域事件：记录"已经发生的事实"

### 理论定位

领域事件是对**已经发生且不可撤销的业务事实**的建模，通常用过去式命名（`OrderCreated`、`OrderPaid`、`OrderCompleted`）。它与两个相邻概念需要区分：

| 对照 | 命令（Command） | 领域事件（Domain Event） | 集成事件（Integration Event） |
|:---|:---|:---|:---|
| 表达什么 | 请求执行某个动作（意图） | 领域内已发生的事实 | 跨边界对外公布的事实 |
| 可否被拒绝 | 可以，校验不通过即抛异常 | 不可以，事实已经成立 | 不可以，事实已经成立 |
| 典型作用 | 驱动用例执行 | 解耦聚合内部后续逻辑 | 解耦跨上下文/跨服务的下游系统 |
| 本仓库对应 | `OrderAppService` 的用例方法 | `OrderCreatedEvent` / `OrderPaidEvent` | `OrderCompleted`（Modulith 跨模块事件） |

事件机制的价值在于**发布方不需要知道谁在监听**：订单只需记录"已支付"，通知、对账、积分等下游各自订阅，新增消费者时订单代码不用改。代价是引入最终一致性与重复投递风险，因此可靠投递与幂等处理必须在工程层补齐（见 [04](/04-spring-modulith-guide) 与 [06](/06-pitfalls-and-faq)）。

本项目的事件基类是抽象类 [OrderEvent](../domain/src/main/java/com/xb/ddd/domain/event/OrderEvent.java)，构造时自动记录 `occurredAt`；两个具体事件是 `final` 字段的普通类，通过继承获得时间戳：

```java
public abstract class OrderEvent {
    private final LocalDateTime occurredAt;
    protected OrderEvent() { this.occurredAt = LocalDateTime.now(); }
    public LocalDateTime occurredAt() { return occurredAt; }
}

public class OrderCreatedEvent extends OrderEvent {
    private final Long orderId;
    private final Long userId;
    private final Money totalAmount;
    // getter 省略
}

public class OrderPaidEvent extends OrderEvent {
    private final Long orderId;
    private final Money paidAmount;
    // getter 省略
}
```

> 对照：[modulith 模块的 `OrderCompleted`](../modulith/src/main/java/com/xb/modulith/order/OrderCompleted.java) 才使用 `record`。两套示例刻意展示了 Java 中实现不可变事件的两种方式。

聚合根内部收集：

```java
private final List<OrderEvent> domainEvents = new ArrayList<>();

public void pay() {
    assertStatus(OrderStatus.CREATED);
    this.status = OrderStatus.PAID;
    this.domainEvents.add(new OrderPaidEvent(this.id, this.totalAmount));
}

public List<OrderEvent> popEvents() {
    var events = List.copyOf(this.domainEvents);
    this.domainEvents.clear();
    return events;
}
```

`popEvents()` 的语义是"取走并清空"——避免重复发布，由 [OrderTest](../start/src/test/java/com/xb/ddd/OrderTest.java) 的 `popEvents_returnsAndClears` 验证。

### 一个刻意的教学缺口

主示例的生产代码中，`popEvents()` **没有任何调用方**；全仓库只有 `OrderTest` 调用它。也就是说：事件被收集了，但从没被发布。

这不是 bug，而是留给读者的练习：

> **练习**：在 `application` 层的 `OrderAppService.payOrder()` 里，`save()` 之后调用 `popEvents()`，把事件交给 `ApplicationEventPublisher` 发布；再写一个监听器记录日志。

而 [Spring Modulith 示例](/04-spring-modulith-guide) 给出了"框架版答案"：`AbstractAggregateRoot.registerEvent()` + `repository.save()` 自动发布 + `@ApplicationModuleListener` 跨模块消费，连失败重投都由 `EVENT_PUBLICATION` 表兜住。

**先看手动版理解原理，再看框架版理解工程化**——这是本项目把两种实现放在一起的原因。

```mermaid
flowchart TB
    A["Order 业务方法<br/>构造 / pay()"] --> B["domainEvents 列表<br/>收集 OrderCreatedEvent / OrderPaidEvent"]
    B --> C["popEvents() 取走并清空"]
    C -. "主示例：生产代码无人调用" .-> D["事件未发布<br/>教学缺口"]
    C ==> E["练习：OrderAppService 调用<br/>ApplicationEventPublisher"]
    E -. "框架版答案" .-> F["04 · Spring Modulith<br/>registerEvent + EVENT_PUBLICATION"]
```

> 这一页是整套课件里我最想让大家记住的设计取舍。主示例里，Order 在构造和支付时会把事件放进自己的 domainEvents 列表，popEvents 负责取走并清空，避免重复发布。但是生产代码里没有任何地方调用 popEvents，只有单元测试调用它。这不是漏写，而是故意留的练习：先看清楚"收集"和"发布"其实是两件事，再去第四章看 Spring Modulith 怎么用注册事件和 EVENT_PUBLICATION 表把发布、失败重投一次补齐。

## 5. 仓储倒置：接口在领域，实现在基础设施

```java
// domain 层：只声明"我需要什么"
public interface OrderRepository {
    void save(Order order);
    Optional<Order> findById(Long id);
}
```

```java
// infrastructure 层：决定"怎么存"
@Repository
public class InMemoryOrderRepository implements OrderRepository {
    private final Map<Long, Order> store = new ConcurrentHashMap<>();
    ...
}
```

依赖方向：`infrastructure → domain`，而 `domain` 完全不知道 Spring、JPA、MyBatis 的存在。

这就是为什么 `domain` 模块的 `pom.xml` 里可以没有任何持久化框架依赖——**领域模型可以在纯 JUnit 下测试**。

## 6. 应用服务：只编排，不决策

[OrderAppService](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) 的 `createOrder` 是标准四步：

```java
@Transactional
public OrderResponse createOrder(OrderCreateRequest request) {
    // 1. 装配值对象
    Address address = new Address(request.province(), request.city(), request.district(), request.detail());
    // 2. 创建实体
    List<OrderItem> orderItems = ...;
    // 3. 创建聚合根
    Order order = new Order(idGen.getAndIncrement(), request.userId(), address, orderItems);
    // 4. 持久化 + 转 DTO
    orderRepository.save(order);
    return OrderResponse.from(order);
}
```

注意这里**没有一行 if 判断业务规则**。所有规则都在 `Order` 与 `Money` 里。

```java
// 退款：委托领域服务，而不是自己在应用层判断
public void requestRefund(Long id) {
    Order order = orderRepository.findById(id).orElseThrow(...);
    orderDomainService.requestRefund(order);   // 业务判断在领域服务
    orderRepository.save(order);
}
```

划分标准一句话：

| 放哪里 | 判断依据 |
|:---|:---|
| 聚合根 | 只涉及**一个**聚合内的规则 |
| 领域服务 | 涉及**多个**聚合，或逻辑不属于任何实体 |
| 应用服务 | 编排用例、管理事务，**不含业务规则** |

> 本项目 `OrderDomainService` 目前只是转发调用，因为退款还没涉及"支付聚合"。等你要实现"退款金额不能超过已支付金额"时，它才真正有存在意义。

> 应用服务最容易犯的错误，是把业务判断写进编排流程。这里有个很简单的自检办法：打开 OrderAppService，看看里面有没有业务规则的 if。createOrder 的四步依次是装配值对象、创建订单项、创建聚合根、持久化和转 DTO，没有规则判断；requestRefund 也只是加载订单、委托领域服务、再保存。至于规则该放在聚合根还是领域服务，标准只有一条：只涉及单个聚合内部的放聚合根，涉及多个聚合的放领域服务。

## 7. 怎么验证领域模型写对了

领域层零框架依赖，测试可以非常轻：

```java
@Test
void 已取消订单不能支付() {
    Order order = new Order(1L, 1L, address, items);
    order.cancel();
    assertThrows(IllegalStateException.class, order::pay);
}
```

判断标准：**如果测一个业务规则需要启动 Spring，说明规则放错层了。**

本仓库的 `start` 模块共 59 个 `@Test` 方法，其中领域层相关规则直接由纯 JUnit 守护：

| 测试类 | 数量 | 守护的规则 |
|:---|:---|:---|
| [MoneyTest](../start/src/test/java/com/xb/ddd/MoneyTest.java) | 8 | 负值校验、加法/乘法、币种一致、`equals`/`hashCode` 精度无关 |
| [AddressTest](../start/src/test/java/com/xb/ddd/AddressTest.java) | 8 | 创建、`withDetail` 返回新实例、`sameCity`、属性相等 |
| [OrderItemTest](../start/src/test/java/com/xb/ddd/OrderItemTest.java) | 4 | 创建与小计计算 |
| [OrderTest](../start/src/test/java/com/xb/ddd/OrderTest.java) | 19 | 状态机流转、金额合计、items 不可变、地址修改、领域事件收集与清空 |
| [OrderDomainServiceTest](../start/src/test/java/com/xb/ddd/OrderDomainServiceTest.java) | 6 | 退款状态校验与完整退款流程 |
| [OrderAppServiceTest](../start/src/test/java/com/xb/ddd/OrderAppServiceTest.java) | 10 | 用例编排、`BizException`、退款全流程 |
| [InMemoryOrderRepositoryTest](../start/src/test/java/com/xb/ddd/InMemoryOrderRepositoryTest.java) | 4 | 保存、查询与覆盖 |

> 这些测试都在 `start` 模块中，但除 `OrderAppServiceTest` 外不需要启动 Spring 上下文——这正是领域层零框架依赖的直接收益。

> 最后给一个可以当场验证的判断标准：如果测一条业务规则需要启动 Spring 容器、需要连数据库，那么这条规则大概率放错层了。看一下 start 模块的 59 个测试，其中 MoneyTest、AddressTest、OrderItemTest、OrderTest 都是纯 JUnit，一毫秒级就能跑完，不需要任何框架上下文。这不是测试写得巧，而是领域模型本身就没有依赖框架。

## 8. 小结

| 概念 | 本项目落点 | 记住一句话 |
|:---|:---|:---|
| 聚合根 | `Order` | 外部只能通过它改数据 |
| 值对象 | `Money` / `Address` | 把校验前移到类型上 |
| 状态机 | `OrderStatus.canTransitTo` | 规则集中，编译期强制覆盖 |
| 领域事件 | `OrderEvent` + `popEvents` | 记录事实，不描述意图 |
| 仓储倒置 | `OrderRepository` | 接口在 domain，实现在 infra |
| 应用服务 | `OrderAppService` | 编排不含规则 |

> 下一课：[03 · 从需求到领域模型](/03-from-requirements-to-domain) —— 按五步法，把"退款"需求一步步落成领域模型。
