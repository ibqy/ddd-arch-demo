---
layout: home

hero:
  name: DDD 架构教学
  text: 代码越便宜，边界越值钱
  tagline: AI 时代为什么仍然需要 DDD：以电商订单演示四层架构、聚合根 Order/OrderItem、值对象 Address/Money、依赖倒置与 Spring Modulith 对照实现
  actions:
    - theme: brand
      text: 开始学习 →
      link: /01-ddd-quick-guide
    - theme: alt
      text: 分享提纲
      link: /05-sharing-playbook
    - theme: alt
      text: GitHub 源码
      link: https://github.com/ibqy/ddd-arch-demo

features:
  - icon: 🏛️
    title: 四层架构
    details: interfaces / application / domain / infrastructure 各层职责与依赖方向
  - icon: 🧱
    title: 聚合根与值对象
    details: Order 聚合根管理 OrderItem，Address / Money 值对象不可变建模
  - icon: 🔄
    title: 依赖倒置
    details: 领域层定义仓储接口，基础设施层实现——Domain 不依赖任何框架
  - icon: 📢
    title: 领域事件
    details: 订单创建等业务事件解耦后续流程，事件即业务事实
  - icon: 🧪
    title: 架构守护测试
    details: Spring Modulith ModularityTests 自动验证模块边界不被破坏
  - icon: ▶️
    title: 双实现对照
    details: DDD 版 8080 / Modulith 版 8081 同时运行，同一场景两种风格对比
---

## 循序渐进 · 学习路线

```mermaid
flowchart TB
    subgraph R1["理解架构"]
        direction LR
        C01["01 · 四层架构<br/>依赖方向与调用链"] --> C02["02 · 领域内核<br/>聚合根 / 值对象 / 状态机"]
    end
    subgraph R2["建模与对照"]
        direction LR
        C03["03 · 建模演练<br/>从需求到领域模型"] --> C04["04 · Modulith 对照<br/>按业务能力切分"]
    end
    subgraph R3["分享与复盘"]
        direction LR
        C05["05 · 分享提纲<br/>核心主线与问答"] --> C06["06 · 踩坑复盘<br/>代码与提交证据"]
    end
    C02 --> C03
    C04 --> C05
```

按 01 → 06 顺序阅读；此前分享过的旧链接会自动跳转到新地址。

> 这份课件按 01 到 06 顺序展开。先看四层依赖方向，再钻进聚合根内部，接着从需求反推建模，然后换 Modulith 视角做对照；第五篇汇总核心主线与常见问答，第六篇收真实踩坑记录。

| 章节 | 主题 | 关键代码 |
|:---|:---|:---|
| [01 · DDD 四层架构快速指南](/01-ddd-quick-guide) | 一次下单穿过四层、依赖倒置实证、首次运行 | `OrderController` / `OrderAppService` / `OrderRepository` |
| [02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events) | 聚合不变量、值对象、状态机、事件收集 | `Order` / `Money` / `OrderStatus` / `OrderEvent` |
| [03 · 从需求到领域模型](/03-from-requirements-to-domain) | 五步法：从"退款"需求长出领域模型 | `OrderDomainService` / `GlobalExceptionHandler` |
| [04 · Spring Modulith 对照](/04-spring-modulith-guide) | 按业务能力切分、模块边界验证、事件注册表 | `OrderManagement` / `OrderCompletedListener` / `ModularityTests` |
| [05 · 分享提纲](/05-sharing-playbook) | 核心主线、代码事实问答与落地路径参考 | — |
| [06 · 踩坑记录与常见误区](/06-pitfalls-and-faq) | 代码与提交中可查证的真实踩坑 | `Money` / `OrderModuleTests` / `IntegrationTests` |

> 分享前建议直接打开 [05 · 分享提纲](/05-sharing-playbook)。

## AI 时代，为什么更需要 DDD

分享主题：**代码越便宜，边界越值钱：AI 时代为什么仍然需要 DDD**。

本节属于基于本仓库代码事实的方法论推论，不引用未经核实的统计或外部报告；右列给出每项约束在源码与测试中可查证的落点，用来证明这些约束不是口号，而是可以落地的工程手段。

```mermaid
flowchart TB
    A["AI 编码让代码产出变快<br/>代码横飞，规则更容易被反复重写"] --> B["放大的风险<br/>规则多副本 · 边界模糊 · 隐性耦合"]
    B --> C["DDD 的约束恰好是护栏<br/>通用语言 · 聚合不变量 · 依赖倒置 · 边界测试"]
    C --> D["结果：业务规则有一处可查、可测、可交接的家"]
```

| AI 时代的变化（推论） | 被放大的风险 | DDD 的对应约束 | 本仓库可查证落点 |
|:---|:---|:---|:---|
| 代码生成更快，同一条规则在 Controller / Service / Job / MQ 被反复写出 | 规则多副本，改一处漏三处 | 通用语言 + 充血模型，把规则收敛到聚合根 | [Order](../domain/src/main/java/com/xb/ddd/domain/model/order/Order.java) 的 `pay()` / `requestRefund()`、[OrderStatus](../domain/src/main/java/com/xb/ddd/domain/model/shared/OrderStatus.java) 的状态机 |
| 代码量膨胀，模块边界只靠口头约定 | 隐性耦合、循环依赖，改一处牵动全链路 | 依赖倒置 + 边界守护测试，把架构约束变成构建期检查 | [domain/pom.xml](../domain/pom.xml) 仅依赖 `common`；[ModularityTests](../modulith/src/test/java/com/xb/modulith/ModularityTests.java) |
| 需求与实现之间出现「看起来能跑、语义不对」的代码 | 模型漂移，人工审查成本上升 | 值对象前置校验 + 显式状态机，让非法状态构造不出来 | [Money](../domain/src/main/java/com/xb/ddd/domain/model/shared/Money.java)、[Address](../domain/src/main/java/com/xb/ddd/domain/model/shared/Address.java) |
| 事务、消息、重试等工程细节被顺手写进业务类 | 技术复杂度侵入业务，换框架即改业务 | 应用层编排、基础设施层实现，领域层框架无关 | [OrderAppService](../application/src/main/java/com/xb/ddd/application/service/OrderAppService.java)、[InMemoryOrderRepository](../infrastructure/src/main/java/com/xb/ddd/infrastructure/repository/InMemoryOrderRepository.java) |
| 代码更容易生成，但「改哪里、为什么这样改」更难判断 | 交接与回归风险上升 | 用例级与模块切片测试作为可执行规格 | [OrderModuleTests](../modulith/src/test/java/com/xb/modulith/order/OrderModuleTests.java)、[IntegrationTests](../modulith/src/test/java/com/xb/modulith/IntegrationTests.java) |

> 一句话结论：**AI 让「写出代码」变便宜，但没有让「定义边界、守护不变量」变便宜。** DDD 的价值因此从「组织代码的方法」进一步变成「给 AI 生成的代码立规矩的护栏」。本仓库不是 AI 编码项目，以上属于方法论延伸；但表中每一项约束都能在源码和测试里查到，详见 [01 · 概念铺垫](/01-ddd-quick-guide) 与 [05 · 分享提纲](/05-sharing-playbook)。

## 概念速查：DDD 的理论骨架

以下属于 DDD 通用理论分类，用于把本仓库散落在各章的概念串成体系；表格右列是经源码核实的对应落点，未实现的部分已明确标注。

| 层次 | 概念 | 定义 | 本仓库落点 | 详见 |
|:---|:---|:---|:---|:---|
| 战略设计 | 子域 | 按业务价值划分的问题域，分为核心域、支撑域、通用域 | 订单与退款规则是教学核心；库存与通知属于配套能力（教学归类，非正式子域划分） | [03](/03-from-requirements-to-domain) |
| 战略设计 | 限界上下文 | 模型与术语生效的显式边界，同名词在不同边界内含义可以不同 | 主示例是单一订单上下文；Modulith 的 `order` / `inventory` / `notification` 是边界雏形 | [03](/03-from-requirements-to-domain)、[04](/04-spring-modulith-guide) |
| 战略设计 | 上下文映射 | 不同上下文之间的协作方式，如发布-订阅、公共门面、防腐层 | `OrderCompleted` 事件解耦下游；`InventoryQuery` 提供同步查询；防腐层未实现 | [03](/03-from-requirements-to-domain) |
| 战术设计 | 实体 / 值对象 | 实体靠身份识别，值对象靠属性识别且不可变 | `OrderItem` 是聚合内实体；`Money` / `Address` 是值对象 | [02](/02-aggregate-domain-events) |
| 战术设计 | 聚合 / 不变量 | 一致性边界与唯一修改入口，聚合根守护业务不变量 | `Order` 是聚合根，`totalAmount` 与明细必须同步 | [02](/02-aggregate-domain-events) |
| 战术设计 | 领域服务 / 仓储 / 领域事件 | 跨聚合规则、持久化契约、已发生的事实 | `OrderDomainService`、`OrderRepository`、`OrderEvent` | [02](/02-aggregate-domain-events) |
| 架构落地 | 依赖倒置 | 高层模块与低层模块都依赖抽象，领域层不依赖技术细节 | `OrderRepository` 接口在 `domain`，`InMemoryOrderRepository` 在 `infrastructure` | [01](/01-ddd-quick-guide) |
| 架构落地 | 最终一致性 | 跨边界的状态变化不放在同一事务里，由事件驱动逐步收敛 | `EVENT_PUBLICATION` 表 + `@ApplicationModuleListener` 异步投递 | [04](/04-spring-modulith-guide) |
| 落地方法 | 事件风暴 / 绞杀者模式 | 工作坊圈出上下文边界；存量系统按试点逐步替换 | 参考材料中的团队实践方法，本仓库未实现 | [03](/03-from-requirements-to-domain)、[05](/05-sharing-playbook) |
| 落地方法 | CQRS 读模型 / 本地事件表 | 聚合负责改对、读模型负责查快；可靠投递先做本地事件表 | 本地事件表对应 `EVENT_PUBLICATION`；读模型未实现 | [02](/02-aggregate-domain-events)、[04](/04-spring-modulith-guide) |

> 上表中「落地方法」两行整理自《DDD 在 Spring 团队里的落地实践》分享材料，属于团队实践建议，与本仓库代码事实分开标注。

## 代码地图

| 模块 | 关键类 | 职责 |
|:---|:---|:---|
| `domain` | `Order` / `Money` / `Address` / `OrderRepository` | 聚合根、值对象、仓储接口（仅依赖 `common`，框架无关） |
| `application` | `OrderAppService` | 用例编排与事务边界 |
| `infrastructure` | `InMemoryOrderRepository` | 仓储实现（可替换为 JPA / MyBatis） |
| `interfaces` | `OrderController` / `GlobalExceptionHandler` | HTTP 入口、DTO 校验与异常映射 |
| `start` | `DddApplication` / `DomainConfig` | 启动入口与领域服务 Bean 注册 |
| `modulith` | `OrderManagement` / `OrderCompletedListener` | 模块化单体的公共门面与事件消费 |

## 在路线中的位置

> **Java × AI 进阶路线** · 阶段 1「架构与资金安全」第 1 站  
> 上一站：[MyBatis-Plus 从零到原理](https://ibqy.github.io/mybatis-plus-demo/) ｜ 下一站：[Spring Cloud 微服务](https://ibqy.github.io/spring-cloud-micro-demo/)  
> 完整路线：[ibqy.github.io/curriculum](https://ibqy.github.io/curriculum)

## 启动

```bash
mvn -pl start spring-boot:run      # DDD 四层版，8080
mvn -pl modulith spring-boot:run   # Modulith 版，8081
```
