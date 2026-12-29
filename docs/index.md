---
layout: home

hero:
  name: DDD 架构教学
  text: 电商订单场景双实现对照
  tagline: 以电商订单演示 DDD 四层架构：聚合根 Order/OrderItem、值对象 Address/Money、依赖倒置、领域事件，并与 Spring Modulith 对照实现
  actions:
    - theme: brand
      text: 开始学习 →
      link: /01-ddd-quick-guide
    - theme: alt
      text: 分享演示手册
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
        C05["05 · 演示手册<br/>逐字稿与现场命令"] --> C06["06 · 踩坑复盘<br/>代码与提交证据"]
    end
    C02 --> C03
    C04 --> C05
```

按 01 → 06 顺序阅读；此前分享过的旧链接会自动跳转到新地址。

> 这份课件按 01 到 06 顺序展开。先看四层依赖方向，再钻进聚合根内部，接着从需求反推建模，然后换 Modulith 视角做对照；第五篇是今晚可以直接照念的演示手册，第六篇收真实踩坑记录。

| 章节 | 主题 | 关键代码 |
|:---|:---|:---|
| [01 · DDD 四层架构快速指南](/01-ddd-quick-guide) | 一次下单穿过四层、依赖倒置实证、首次运行 | `OrderController` / `OrderAppService` / `OrderRepository` |
| [02 · 聚合根、值对象与领域事件](/02-aggregate-domain-events) | 聚合不变量、值对象、状态机、事件收集 | `Order` / `Money` / `OrderStatus` / `OrderEvent` |
| [03 · 从需求到领域模型](/03-from-requirements-to-domain) | 五步法：从"退款"需求长出领域模型 | `OrderDomainService` / `GlobalExceptionHandler` |
| [04 · Spring Modulith 对照](/04-spring-modulith-guide) | 按业务能力切分、模块边界验证、事件注册表 | `OrderManagement` / `OrderCompletedListener` / `ModularityTests` |
| [05 · 分享演示手册](/05-sharing-playbook) | 逐分钟讲解脚本、现场命令、异常速查与 Q&A | — |
| [06 · 踩坑记录与常见误区](/06-pitfalls-and-faq) | 代码与提交中可查证的真实踩坑 | `Money` / `OrderModuleTests` / `IntegrationTests` |

> 分享前建议直接打开 [05 · 分享演示手册](/05-sharing-playbook)。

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
