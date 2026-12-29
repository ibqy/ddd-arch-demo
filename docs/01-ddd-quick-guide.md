# 01 · DDD 四层架构快速指南

> 结论先行：DDD 的核心不是"分了四层"，而是**所有依赖指向领域层**。
> 分层的价值在于让业务规则有一个不被框架污染、可以独立测试的地方。

本篇先用一次「创建订单」请求把四层串起来，再逐层拆解职责。读完你应该能回答：一个请求从 HTTP 进来，经过了哪些类，业务规则具体落在哪一行。

## 1. 架构总览

```
┌──────────────────────────────────────────────────┐
│              interfaces  （接口层）                │
│  OrderController — 处理 HTTP 请求/响应             │
│  GlobalExceptionHandler — 异常 → HTTP 状态码       │
├──────────────────────────────────────────────────┤
│              application （应用层）                │
│  OrderAppService — 用例编排、事务管理              │
│  OrderCreateRequest / OrderResponse — DTO          │
├──────────────────────────────────────────────────┤
│               domain     （领域层）                │
│  Order（聚合根）→ OrderItem（实体）                 │
│  Address / Money（值对象）→ OrderStatus（枚举）     │
│  OrderRepository（接口）→ OrderDomainService       │
│  OrderEvent / OrderCreatedEvent / OrderPaidEvent   │
├──────────────────────────────────────────────────┤
│          infrastructure （基础设施层）              │
│  InMemoryOrderRepository — 仓储实现                │
└──────────────────────────────────────────────────┘
```

依赖方向是**单向**的：外层依赖内层，`domain` 不依赖任何上层或框架。这一点在 Maven 依赖里可以直接验证：[domain/pom.xml](../domain/pom.xml) 只依赖 `common` 一个模块，没有 Spring、JPA、MyBatis。

## 2. 一次下单穿过四层

以 `POST /api/orders` 为例，按顺序经过 5 个类：

| 步骤 | 类与方法 | 做了什么 | 不该做什么 |
|:---|:---|:---|:---|
| ① | [OrderController.create](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) | `@Valid` 触发参数校验，接收 `OrderCreateRequest`，转调应用服务 | 不写业务判断 |
| ② | [OrderAppService.createOrder](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) | 装配 `Address` / `OrderItem` / `Money`，创建 `Order`，调用仓储，转 `OrderResponse` | 不判断"能不能下单"（规则在领域对象里） |
| ③ | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 构造函数 | 把 `items` 包成不可变列表，状态置 `CREATED`，用 `reduce(Money::add)` 算出 `totalAmount`，登记 `OrderCreatedEvent` | 不关心 HTTP、数据库、Spring |
| ④ | [OrderRepository.save](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) | 领域层定义的接口，只声明 `save` 和 `findById` | 不包含实现细节 |
| ⑤ | [InMemoryOrderRepository.save](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) | 用 `ConcurrentHashMap` 存下聚合根 | 不修改聚合内部状态 |

调用链可以记成一句话：

```
HTTP JSON → @Valid → DTO → 应用服务装配 → 聚合根守护规则 → 仓储接口 → 仓储实现 → DTO → HTTP JSON
```

**关键观察**：`OrderAppService.createOrder` 里没有一行 `if` 判断业务规则。金额合计、初始状态、事件登记都在 `Order` 构造函数里完成；单价为正、订单项非空由 [OrderCreateRequest](../application/src/main/java/com/xb/ddd/application/dto/OrderCreateRequest.java) 的 JSR-303 注解在入口挡住；金额不能为负、币种一致由 [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 自己守住。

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

## 4. 依赖倒置落地在哪

很多资料把"依赖倒置"讲得很抽象，本仓库可以只看两个文件：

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

完整端点与异常示例见根目录 [README.md](../README.md)。

## 6. 下一步

- 想看业务规则怎么关进领域对象：[03 · 聚合根、值对象与领域事件](/03-aggregate-domain-events)
- 想按需求一步步建出模型：[04 · 从需求到领域模型](/04-from-requirements-to-domain)
- 想看"按业务能力切分"的另一种风格：[02 · Spring Modulith](/02-spring-modulith-guide)
