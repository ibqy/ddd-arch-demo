# 01 · DDD 四层架构快速指南

> 结论先行：DDD 的核心不是"分了四层"，而是**所有依赖指向领域层**。
> 分层的价值在于让业务规则有一个不被框架污染、可以独立测试的地方。

本篇先用一次「创建订单」请求把四层串起来，再逐层拆解职责。读完你应该能回答：一个请求从 HTTP 进来，经过了哪些类，业务规则具体落在哪一行。

> **讲解词（可照读）**：各位好，今天不讲抽象概念，先看一个可以跑起来的工程。这个仓库只演示一件事：把业务规则放在一个干净的地方，让所有技术依赖都朝它指向。我们先看整体依赖方向，再跟着一次真实的下单请求，把四层从头走到尾。

## 1. 架构总览

```mermaid
flowchart TB
    subgraph IF["interfaces 接口层"]
        CTRL["OrderController<br/>HTTP 入口与 @Valid 校验"]
        EXH["GlobalExceptionHandler<br/>异常到 HTTP 状态码映射"]
    end
    subgraph APP["application 应用层"]
        SVC["OrderAppService<br/>用例编排与事务边界"]
        DTO["OrderCreateRequest / OrderResponse"]
    end
    subgraph DOM["domain 领域层（核心）"]
        AGG["Order 聚合根 + OrderItem 实体"]
        VO["Address / Money 值对象 + OrderStatus 枚举"]
        REPOIF["OrderRepository 接口"]
        DS["OrderDomainService 领域服务"]
        EVT["OrderEvent / OrderCreatedEvent / OrderPaidEvent"]
    end
    subgraph INF["infrastructure 基础设施层"]
        REPOIMPL["InMemoryOrderRepository<br/>ConcurrentHashMap 实现"]
    end
    CTRL --> SVC
    SVC --> AGG
    SVC --> DS
    SVC --> REPOIF
    REPOIF -. 实现 .-> REPOIMPL
    EXH -. 捕获异常 .-> CTRL
```

箭头方向就是代码里的编译期依赖方向：外层指向内层，虚线表示"接口在领域层、实现在基础设施层"的倒置关系。这一点在 Maven 依赖里可以直接验证：[domain/pom.xml](../domain/pom.xml) 只依赖 `common` 一个模块，没有 Spring、JPA、MyBatis。

> **讲解词（可照读）**：请看这张图，最上面是接口层，只负责 HTTP；往下一层是应用层，负责把一次用例串起来；再往里是领域层，装着订单、金额、地址、状态机这些真正的业务概念；最下面基础设施层实现仓储。注意箭头全部指向中间的领域层，领域层自己不认识 Spring，也不认识数据库。这就是为什么业务规则可以脱离框架单独做单元测试。

## 2. 一次下单穿过四层

以 `POST /api/orders` 为例，按顺序经过 5 个类：

```mermaid
sequenceDiagram
    autonumber
    actor Client as 客户端
    participant C as OrderController
    participant A as OrderAppService
    participant O as Order 聚合根
    participant RI as OrderRepository 接口
    participant IM as InMemoryOrderRepository

    Client->>C: POST /api/orders（JSON）
    C->>C: @Valid 触发 JSR-303 校验
    C->>A: createOrder(OrderCreateRequest)
    A->>A: 装配 Address / OrderItem / Money
    A->>O: new Order(id, userId, address, items)
    O->>O: 冻结 items、算 totalAmount、登记 OrderCreatedEvent
    A->>RI: save(order)
    RI->>IM: 调用实现类
    IM->>IM: store.put(order.id(), order)
    A-->>C: OrderResponse.from(order)
    C-->>Client: 200 JSON（金额用字符串）
```

| 步骤 | 类与方法 | 做了什么 | 不该做什么 |
|:---|:---|:---|:---|
| ① | [OrderController.create](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) | `@Valid` 触发参数校验，接收 `OrderCreateRequest`，转调应用服务 | 不写业务判断 |
| ② | [OrderAppService.createOrder](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) | 装配 `Address` / `OrderItem` / `Money`，创建 `Order`，调用仓储，转 `OrderResponse` | 不判断"能不能下单"（规则在领域对象里） |
| ③ | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 构造函数 | 把 `items` 包成不可变列表，状态置 `CREATED`，用 `reduce(Money::add)` 算出 `totalAmount`，登记 `OrderCreatedEvent` | 不关心 HTTP、数据库、Spring |
| ④ | [OrderRepository.save](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) | 领域层定义的接口，只声明 `save` 和 `findById` | 不包含实现细节 |
| ⑤ | [InMemoryOrderRepository.save](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) | 用 `ConcurrentHashMap` 存下聚合根 | 不修改聚合内部状态 |

**关键观察**：`OrderAppService.createOrder` 里没有一行 `if` 判断业务规则。金额合计、初始状态、事件登记都在 `Order` 构造函数里完成；单价为正、订单项非空由 [OrderCreateRequest](../application/src/main/java/com/xb/ddd/application/dto/OrderCreateRequest.java) 的 JSR-303 注解在入口挡住；金额不能为负、币种一致由 [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 自己守住。

> **讲解词（可照读）**：跟着时序图走一遍。请求先到 Controller，@Valid 帮我们挡住空字段和负数；然后进入应用服务，应用服务只做装配工作，把 JSON 里的普通字段变成 Address、Money 和 OrderItem 这些领域对象；接着创建 Order 聚合根，总金额和初始状态、订单已创建事件都在这一刻确定；最后通过仓储接口存进内存实现，再转成响应 DTO 返回。请大家特别注意第三步：应用服务里没有一行判断业务规则的 if，规则全部沉到了 Order 和 Money 里面。这就是 DDD 和普通三层 CRUD 最直观的区别。

## 3. 每一层包含什么

下表"Maven 依赖"列取自各模块 `pom.xml` 的真实声明：

| 层 | 包含 | Maven 依赖声明 | 核心职责 |
|:---|:---|:---|:---|
| **domain** | Entity、Value Object、Aggregate、Repository 接口、Domain Service、Domain Event | 仅 `common` | 承载业务规则，框架无关 |
| **application** | AppService（用例编排）、DTO | `domain` + `spring-context` / `spring-tx` / `jakarta.validation-api` | 编排用例、管理事务、隔离领域模型 |
| **infrastructure** | Repository 实现、ORM 映射、消息发送 | `application`（传递获得 `domain`）+ `spring-boot-starter-web` | 实现 `domain` 定义的仓储接口 |
| **interfaces** | Controller、全局异常处理、请求/响应转换 | `application` + `spring-boot-starter-web` / `validation` | HTTP 协议适配、异常映射 |
| **start** | 启动入口、Bean 注册 | `interfaces` + `infrastructure` | 组装各层并启动应用 |

注意 `start` 层的 [DomainConfig](../start/src/main/java/com/xb/ddd/start/DomainConfig.java)：[OrderDomainService](../domain/src/main/java/com/xb/ddd/domain/service/OrderDomainService.java) 是纯 Java 类，没有 `@Service` 注解，由配置类通过 `@Bean` 注册。这样领域层不需要引入 Spring 依赖。

> **讲解词（可照读）**：这一页可以回答一个常见质疑：领域层真的没有框架依赖吗？我们打开 domain 模块的 pom.xml，它只声明了 common 一个依赖，没有 Spring、没有 JPA、没有 MyBatis。领域服务 OrderDomainService 也没有加 @Service 注解，而是由启动模块里的 DomainConfig 用 @Bean 注册进来。这个安排看似多写了几行配置，换来的是领域层完全框架无关，换 Web 框架或者换持久化框架时，业务代码不必跟着改。

## 4. 依赖倒置落地在哪

很多资料把"依赖倒置"讲得很抽象，本仓库可以只看两个文件和一个对比图：

```mermaid
flowchart LR
    subgraph BAD["没有依赖倒置"]
        B1["领域层<br/>直接调用 JdbcTemplate / JPA"]
        B2["数据库实现细节"]
        B1 --> B2
    end
    subgraph GOOD["本仓库：依赖倒置"]
        G1["domain<br/>OrderRepository 接口"]
        G2["infrastructure<br/>InMemoryOrderRepository"]
        G2 -->|"implements"| G1
    end
```

```java
// domain：只声明"我需要什么"，不关心怎么存
public interface OrderRepository {
    void save(Order order);
    Optional<Order> findById(Long id);
}
```

```java
// infrastructure：决定"怎么存"
@Repository
public class InMemoryOrderRepository implements OrderRepository {
    private final Map<Long, Order> store = new ConcurrentHashMap<>();
}
```

接口在 `domain`，实现在 `infrastructure`。`infrastructure/pom.xml` 虽然声明依赖 `application`（借此传递拿到 `domain`），但它实现的契约属于 `domain`。换数据库时只需替换实现类，领域模型和测试用例一行不用改。

> **讲解词（可照读）**：左边是很多项目里常见的情况，领域代码直接调用数据库 API，于是业务规则和存储技术绑死了。右边是本仓库的做法：领域层只说"我需要一个能保存订单的东西"，也就是 OrderRepository 接口；基础设施层决定"我用 ConcurrentHashMap 来存"。以后要换成 JPA 或 MyBatis，只要新增一个实现类，领域层和测试都不动。这就是依赖倒置在这份代码里的具体落点。

## 5. 跑起来，验证你的理解

前置条件：JDK 21+、Maven 3.9+（版本见根 [pom.xml](../pom.xml)）。

```bash
# 主示例：四层架构，端口 8080
mvn -pl start spring-boot:run
```

```bash
# 创建订单
curl -X POST http://localhost:8080/api/orders \
  -H "Content-Type: application/json" \
  -d '{
    "userId":1,
    "province":"广东省",
    "city":"深圳市",
    "district":"南山区",
    "detail":"科技园C座",
    "items":[{"productId":101,"productName":"机械键盘","unitPrice":399,"quantity":1}]
  }'

# 查询订单
curl http://localhost:8080/api/orders/1

# 支付 → 申请退款 → 完成退款
curl -X POST http://localhost:8080/api/orders/1/pay
curl -X POST http://localhost:8080/api/orders/1/refund
curl -X POST http://localhost:8080/api/orders/1/refund/complete
```

响应里的金额是字符串（`OrderResponse.from` 使用 `toPlainString()`），避免 JSON 序列化造成的精度损失。若对已支付订单重复调用 `/pay`，[GlobalExceptionHandler](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/GlobalExceptionHandler.java) 会把 `IllegalStateException` 映射为 HTTP 409；查询不存在的订单则抛出 `BizException(404, "订单不存在")`，映射为 HTTP 400。

> **讲解词（可照读）**：演示的时候我建议先创建订单，再查一次，然后依次支付、申请退款、完成退款。大家观察两个细节：第一，响应里的 totalAmount 是字符串，这是为了不让 JSON 浮点数丢精度；第二，如果我对已经支付的订单再点一次支付，接口会返回 409 冲突，而领域层抛出的其实只是 IllegalStateException，状态码是接口层翻译过去的。领域层只负责说"状态不合法"，不负责决定 HTTP 状态码。

完整端点与异常示例见根目录 [README.md](../README.md)。

## 6. 下一步

- 想看业务规则怎么关进领域对象：[02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events)
- 想按需求一步步建出模型：[03 · 从需求到领域模型](/03-from-requirements-to-domain)
- 想看"按业务能力切分"的另一种风格：[04 · Spring Modulith](/04-spring-modulith-guide)
