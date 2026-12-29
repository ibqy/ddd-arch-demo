# 01 · DDD 四层架构快速指南

> 结论先行：DDD 的核心不是"分了四层"，而是**所有依赖指向领域层**。
> 分层的价值在于让业务规则有一个不被框架污染、可以独立测试的地方。

本篇先用一次「创建订单」请求把四层串起来，再逐层拆解职责。读完你应该能回答：一个请求从 HTTP 进来，经过了哪些类，业务规则具体落在哪一行。

> 各位好，今天不讲抽象概念，先看一个可以跑起来的工程。这个仓库只演示一件事：把业务规则放在一个干净的地方，让所有技术依赖都朝它指向。我们先看整体依赖方向，再跟着一次真实的下单请求，把四层从头走到尾。

## 概念铺垫：DDD 解决什么问题

本节是 DDD 通用理论铺垫，不涉及本仓库的具体实现；后文各节再把概念一一落到代码上。其中「团队实践」部分的观点与方法参考《DDD 在 Spring 团队里的落地实践》分享材料，已与本仓库代码事实分开标注。

### 0. 从现状出发：问题不在"用了 Service"

典型的存量 Spring 业务方法长这样（参考材料中的示意形状，非本仓库代码）：

```java
@Service
public class OrderServiceImpl implements OrderService {
    @Transactional
    public void submit(Long orderId) {
        OrderPO po = orderMapper.selectById(orderId);
        if (po.getStatus() == 3) throw new BizException("已提交");
        List<ItemPO> items = itemMapper.selectByOrderId(orderId);
        UserPO user = userMapper.selectById(po.getUserId());
        CouponPO coupon = couponMapper.selectByCode(po.getCouponCode());
        // ... 大量校验、算价、改状态、发消息、写流水、调外部接口
        orderMapper.updateStatus(orderId, 1);
        mqProducer.send("order.submitted", orderId);
        logService.save(...);
    }
}
```

问题不在于使用了 `Service` 或 `@Transactional`，而在于四个结构性症状：

- 业务规则散落在 Service、Controller、定时任务、MQ 消费者中，**同一份规则存在多个副本**；
- 数据库表结构直接等同于代码结构，改表即改代码，改代码即改表；
- 新人接手只能靠读 SQL 反推业务含义；
- 单个方法持续膨胀，没人敢动，只能继续追加 `if`。

DDD 要回答的是两个问题：**业务规则到底该放在哪，边界该划在哪**。

> 一句话概括（参考材料）：**DDD = 用业务语言划边界，把规则收敛到边界内，让代码结构和组织结构对齐。**

这也是战略设计不能省的原因：只学战术模式、不划边界，容易做出一堆"换了名字的 Service"；边界划对了但没有战术手段，最后又会退回贫血模型。参考材料的判断是，多数 DDD 落地失败发生在"只做战术、不做战略"。

### 1. 业务复杂度与技术复杂度

软件系统的复杂度来自两个相互独立的方向：

| 复杂度 | 内容 | 典型表现 |
|:---|:---|:---|
| 业务复杂度 | 业务规则、状态流转、不变量、术语歧义 | "支付后能不能退款""退款中能不能再申请""已签收能不能取消" |
| 技术复杂度 | 框架、存储、并发、网络、部署 | 换 ORM、加缓存、拆服务、异步消息重试 |

DDD（Domain-Driven Design，领域驱动设计）处理的是**业务复杂度**：先把业务概念和规则建成一个可独立验证的模型，再让技术设施围绕这个模型组织。技术复杂度可以靠框架和基础设施隔离，但业务规则如果散落在 Controller、Service、SQL 和脚本里，任何技术升级都会牵动全链路。

### 2. 通用语言：模型是代码，不是文档

**通用语言（Ubiquitous Language）**是 DDD 的核心约束：业务方与技术人员对同一概念使用同一组词，并且这组词直接出现在类名、方法名、枚举值和测试名里。

- 需求文档写"申请退款"，代码里对应 `Order.requestRefund()`，状态枚举里对应 `REFUNDING`；
- 需求文档写"金额不能为负"，代码里对应 `Money` 的构造函数校验，而不是某张表上的注释；
- 当需求里的词在代码里找不到对应物，或者同名对象在不同页面含义不一致，就出现了**模型漂移**。

通用语言的价值不在于命名规范，而在于消除"业务说的"和"程序做的"之间的翻译层。翻译层越少，需求变更时漏改的概率越低。

### 3. 战略设计与战术设计

DDD 通常分为两层工作，二者解决的问题不同：

```mermaid
flowchart TB
    subgraph S["战略设计：决定边界"]
        direction TB
        S1["子域<br/>识别业务价值主次"] --> S2["限界上下文<br/>划定模型与术语边界"] --> S3["上下文映射<br/>定义边界间协作"]
    end
    subgraph T["战术设计：实现模型"]
        direction TB
        T1["实体 / 值对象"] --> T2["聚合根 / 不变量"] --> T3["领域服务 / 仓储 / 事件"]
    end
    S3 ==> T1
```

| 层次 | 关注点 | 核心构件 | 典型问题 |
|:---|:---|:---|:---|
| 战略设计 | 系统与组织层面的边界 | 子域、限界上下文、上下文映射 | 哪些业务该独立建模？两个模块怎么协作？ |
| 战术设计 | 单个上下文内的模型表达 | 实体、值对象、聚合、领域服务、仓储、领域事件 | 业务规则写在哪个对象里？一致性边界多大？ |

本仓库的 01–03 篇主要讲战术设计，03 篇补充战略设计视角，04 篇用 Spring Modulith 展示战略边界在代码结构中的落地。

### 4. 贫血模型与充血模型

DDD 的战术构件最终要回答一个问题：**业务行为放在哪里**。

| 模型 | 特征 | 后果 |
|:---|:---|:---|
| 贫血模型 | 领域对象只有字段与 getter/setter，业务规则集中在 ProcessService / Manager 中 | 对象无法自我保护，同一规则容易在多个 Service 里重复实现 |
| 充血模型 | 领域对象持有业务行为，方法名即业务动词，不变量在对象内部守护 | 规则内聚，可以脱离 Spring 与数据库直接单元测试 |

本仓库的 [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 属于充血模型：`pay()`、`cancel()`、`requestRefund()` 都是对象自己的行为，[OrderAppService](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) 只做用例编排。判断标准很直接：如果删掉所有 Service 后对象只剩 getter/setter，就是贫血模型。

### 5. 四层架构与六边形、洋葱、整洁架构的关系

四层架构不是 DDD 的唯一架构写法。六边形架构（端口与适配器）、洋葱架构、整洁架构都围绕同一个原则组织代码：**业务内核在中心，技术细节在外围，依赖方向由外向内**。

| 架构风格 | 核心隐喻 | 与本仓库的对应关系 |
|:---|:---|:---|
| 六边形架构 | 端口（Port）+ 适配器（Adapter） | `OrderRepository` 是端口，`InMemoryOrderRepository` 是适配器 |
| 洋葱架构 | 同心圆，外层依赖内层 | `domain` 在最内，`interfaces` / `infrastructure` 在外 |
| 整洁架构 | 依赖规则由外向内 | `domain` 不引入 Spring / JPA / MyBatis |
| 本仓库四层 | interfaces / application / domain / infrastructure | 是上述原则在 Maven 多模块中的具体落地 |

以上架构风格名称属于通用概念对照；本仓库只实现了四层 Maven 模块，没有引入六边形或整洁架构的专门框架。

### 6. 团队实践中的依赖妥协边界

"领域层零框架依赖"是理想状态，存量项目落地时需要考虑妥协成本。以下为参考材料中的团队实践建议，**不是本仓库已实现的约束**：

| 依赖类型 | 团队实践建议 | 理由 |
|:---|:---|:---|
| `jakarta.validation`、Lombok | 允许 | 只影响编译期或注解校验，不绑定持久化与 Web 框架 |
| `@Transactional` | 不允许出现在 `domain` | 事务属于用例编排，应放在 `application` 层 |
| JPA 注解 | 存量项目可暂允许；新项目建议 POJO + 转换器 | 存量改造优先控制改动面；新项目保持领域模型纯净 |

本仓库采取的是更严格的一档：[domain/pom.xml](../domain/pom.xml) 只声明 `common`，连 `jakarta.validation` 和 Lombok 都没有引入；[OrderDomainService](../domain/src/main/java/com/xb/ddd/domain/service/OrderDomainService.java) 由启动层 [DomainConfig](../start/src/main/java/com/xb/ddd/start/DomainConfig.java) 以 `@Bean` 注册，从而完全不含 Spring 注解。

### 7. AI 时代的新变量：DDD 从「锦上添花」变成「护栏」

以下为方法论推论，不是本仓库可测的代码事实；文中不引用未经核实的统计或外部报告。

当 AI 编码工具把「写出一段能跑的代码」的成本大幅压低，系统的主要风险随之从「写不出来」转向「写得太快、边界失守」。三个变化最值得警惕：

1. **规则复制变容易**：同一条「支付后不能重复退款」的判断，可以在 Controller、Service、定时任务、消息消费者里各自生成一遍，且每一份看起来都合理。DDD 的应对是把规则收敛到聚合根与状态机，让业务不变量只有一处定义（本仓库对应 [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 与 [OrderStatus](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java)）。
2. **边界模糊变隐蔽**：代码量增长后，模块之间若只靠口头约定，依赖会迅速交叉。DDD 的应对是依赖倒置配合可执行的结构测试，把「谁可以依赖谁」变成构建期就能验证的约束（本仓库对应 [domain/pom.xml](../domain/pom.xml) 与 [ModularityTests](../modulith/src/test/java/com/xb/modulith/ModularityTests.java)）。
3. **审查负担变重**：审查者面对大量看似正确的生成代码，最难判断的不是语法，而是「这段话是否符合业务语义、改了会影响哪些不变量」。通用语言、值对象前置校验与用例级测试，提供了可核对的锚点（本仓库对应 [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java)、[OrderModuleTests](../modulith/src/test/java/com/xb/modulith/order/OrderModuleTests.java)）。

因此，AI 时代 DDD 的必要性不是变弱，而是换了一层含义：它不只是「怎么组织代码」的方法，更是「给自动生成的代码立规矩」的护栏。完整的「变化—风险—约束—代码落点」对照见 [首页 · AI 时代，为什么更需要 DDD](/)。需要说明，本仓库并未使用 AI 编码工具，以上属于基于现有代码结构的方法论延伸，与源码事实分开标注。

## 1. 架构总览

```mermaid
flowchart TB
    subgraph IF["interfaces 接口层"]
        CTRL["OrderController（HTTP 入口 / @Valid）<br/>GlobalExceptionHandler（异常映射）"]
    end
    subgraph APP["application 应用层"]
        SVC["OrderAppService（用例编排 / 事务边界）<br/>OrderCreateRequest / OrderResponse"]
    end
    subgraph DOM["domain 领域层（核心 · 零框架依赖）"]
        AGG["Order 聚合根 + OrderItem 实体<br/>Address / Money 值对象 · OrderStatus 枚举"]
        CORE["OrderRepository 接口 · OrderDomainService<br/>OrderEvent / OrderCreatedEvent / OrderPaidEvent"]
        AGG --- CORE
    end
    subgraph INF["infrastructure 基础设施层"]
        REPOIMPL["InMemoryOrderRepository<br/>ConcurrentHashMap 实现"]
    end
    CTRL --> SVC
    SVC --> AGG
    SVC --> CORE
    CORE -. 实现 .-> REPOIMPL
```

箭头方向就是代码里的编译期依赖方向：外层指向内层，虚线表示"接口在领域层、实现在基础设施层"的倒置关系。这一点在 Maven 依赖里可以直接验证：[domain/pom.xml](../domain/pom.xml) 只依赖 `common` 一个模块，没有 Spring、JPA、MyBatis。

> 请看这张图，最上面是接口层，只负责 HTTP；往下一层是应用层，负责把一次用例串起来；再往里是领域层，装着订单、金额、地址、状态机这些真正的业务概念；最下面基础设施层实现仓储。注意箭头全部指向中间的领域层，领域层自己不认识 Spring，也不认识数据库。这就是为什么业务规则可以脱离框架单独做单元测试。

## 2. 一次下单穿过四层

以 `POST /api/orders` 为例，按顺序经过 5 个类：

```mermaid
sequenceDiagram
    autonumber
    actor Client as 客户端
    participant C as Controller
    participant A as AppService
    participant O as Order
    participant RI as 仓储接口
    participant IM as 内存仓储

    Client->>C: POST /api/orders
    C->>C: @Valid 校验
    C->>A: createOrder(request)
    A->>A: 装配 Address / Money / OrderItem
    A->>O: new Order(...)
    O->>O: 冻结明细、算总额、登记事件
    A->>RI: save(order)
    RI->>IM: 调用实现
    IM->>IM: store.put(...)
    A-->>C: OrderResponse.from(order)
    C-->>Client: 200 JSON（金额为字符串）
```

| 步骤 | 类与方法 | 做了什么 | 不该做什么 |
|:---|:---|:---|:---|
| ① | [OrderController.create](../interfaces/src/main/java/com/xb/ddd/interfaces/controller/OrderController.java) | `@Valid` 触发参数校验，接收 `OrderCreateRequest`，转调应用服务 | 不写业务判断 |
| ② | [OrderAppService.createOrder](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java) | 装配 `Address` / `OrderItem` / `Money`，创建 `Order`，调用仓储，转 `OrderResponse` | 不判断"能不能下单"（规则在领域对象里） |
| ③ | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 构造函数 | 把 `items` 包成不可变列表，状态置 `CREATED`，用 `reduce(Money::add)` 算出 `totalAmount`，登记 `OrderCreatedEvent` | 不关心 HTTP、数据库、Spring |
| ④ | [OrderRepository.save](../domain/src/main/java/com/xb/ddd/domain/repository/OrderRepository.java) | 领域层定义的接口，只声明 `save` 和 `findById` | 不包含实现细节 |
| ⑤ | [InMemoryOrderRepository.save](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) | 用 `ConcurrentHashMap` 存下聚合根 | 不修改聚合内部状态 |

**关键观察**：`OrderAppService.createOrder` 里没有一行 `if` 判断业务规则。金额合计、初始状态、事件登记都在 `Order` 构造函数里完成；单价为正、订单项非空由 [OrderCreateRequest](../application/src/main/java/com/xb/ddd/application/dto/OrderCreateRequest.java) 的 JSR-303 注解在入口挡住；金额不能为负、币种一致由 [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java) 自己守住。

> 跟着时序图走一遍。请求先到 Controller，@Valid 帮我们挡住空字段和负数；然后进入应用服务，应用服务只做装配工作，把 JSON 里的普通字段变成 Address、Money 和 OrderItem 这些领域对象；接着创建 Order 聚合根，总金额和初始状态、订单已创建事件都在这一刻确定；最后通过仓储接口存进内存实现，再转成响应 DTO 返回。请大家特别注意第三步：应用服务里没有一行判断业务规则的 if，规则全部沉到了 Order 和 Money 里面。这就是 DDD 和普通三层 CRUD 最直观的区别。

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

> 这一页可以回答一个常见质疑：领域层真的没有框架依赖吗？我们打开 domain 模块的 pom.xml，它只声明了 common 一个依赖，没有 Spring、没有 JPA、没有 MyBatis。领域服务 OrderDomainService 也没有加 @Service 注解，而是由启动模块里的 DomainConfig 用 @Bean 注册进来。这个安排看似多写了几行配置，换来的是领域层完全框架无关，换 Web 框架或者换持久化框架时，业务代码不必跟着改。

## 4. 依赖倒置落地在哪

**依赖倒置原则（Dependency Inversion Principle，DIP）**包含两条通用表述：高层模块不应依赖低层模块，二者都应依赖抽象；抽象不应依赖细节，细节应依赖抽象。在 DDD 中，这条原则的具体化就是"仓储接口由领域层定义，持久化实现由基础设施层提供"——领域层表达需要什么能力，技术层决定如何满足。

很多资料把"依赖倒置"讲得很抽象，本仓库可以只看两个文件和一个对比图：

```mermaid
flowchart TB
    subgraph BAD["没有依赖倒置"]
        direction TB
        B1["领域层直接调用 JdbcTemplate / JPA"] --> B2["数据库实现细节"]
    end
    subgraph GOOD["本仓库：依赖倒置"]
        direction TB
        G2["infrastructure · InMemoryOrderRepository"] -->|"implements"| G1["domain · OrderRepository 接口"]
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

> 上面是很多项目里常见的情况，领域代码直接调用数据库 API，于是业务规则和存储技术绑死了。下面是本仓库的做法：领域层只说"我需要一个能保存订单的东西"，也就是 OrderRepository 接口；基础设施层决定"我用 ConcurrentHashMap 来存"。以后要换成 JPA 或 MyBatis，只要新增一个实现类，领域层和测试都不动。这就是依赖倒置在这份代码里的具体落点。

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

> 演示的时候我建议先创建订单，再查一次，然后依次支付、申请退款、完成退款。大家观察两个细节：第一，响应里的 totalAmount 是字符串，这是为了不让 JSON 浮点数丢精度；第二，如果我对已经支付的订单再点一次支付，接口会返回 409 冲突，而领域层抛出的其实只是 IllegalStateException，状态码是接口层翻译过去的。领域层只负责说"状态不合法"，不负责决定 HTTP 状态码。

完整端点与异常示例见根目录 [README.md](../README.md)。

## 6. 下一步

- 想看业务规则怎么关进领域对象：[02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events)
- 想按需求一步步建出模型：[03 · 从需求到领域模型](/03-from-requirements-to-domain)
- 想看"按业务能力切分"的另一种风格：[04 · Spring Modulith](/04-spring-modulith-guide)
