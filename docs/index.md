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

## 循序渐进 · 课程结构

按下列顺序阅读；文件名保留原有编号，避免已分享的外部链接失效。

| 顺序 | 章节 | 主题 | 关键代码 |
|:---|:---|:---|:---|
| ① | [01 · DDD 四层架构快速指南](/01-ddd-quick-guide) | 一次下单穿过四层、依赖倒置实证、首次运行 | `OrderController` / `OrderAppService` / `OrderRepository` |
| ② | [03 · 聚合根、值对象与领域事件](/03-aggregate-domain-events) | 聚合不变量、值对象、状态机、事件收集 | `Order` / `Money` / `OrderStatus` / `OrderEvent` |
| ③ | [04 · 从需求到领域模型](/04-from-requirements-to-domain) | 五步法：从"退款"需求长出领域模型 | `OrderDomainService` / `GlobalExceptionHandler` |
| ④ | [02 · Spring Modulith 对照](/02-spring-modulith-guide) | 按业务能力切分、模块边界验证、事件注册表 | `OrderManagement` / `OrderCompletedListener` / `ModularityTests` |
| ⑤ | [05 · 分享演示手册](/05-sharing-playbook) | 逐分钟讲解脚本、现场命令、异常速查与 Q&A | — |
| ⑥ | [06 · 踩坑记录与常见误区](/06-pitfalls-and-faq) | 代码与提交中可查证的真实踩坑 | `Money` / `OrderModuleTests` / `IntegrationTests` |

> 分享前建议直接打开 [05 · 分享演示手册](/05-sharing-playbook)。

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
