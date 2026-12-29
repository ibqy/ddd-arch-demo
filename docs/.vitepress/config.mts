import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

export default withMermaid(defineConfig({
  lang: 'zh-CN',
  title: 'DDD 架构教学',
  description: '以电商订单场景演示 DDD 四层架构与 Spring Modulith 对照实现',
  base: '/ddd-arch-demo/',
  lastUpdated: true,
  markdown: {
    config(md) {
      const defaultLink =
        md.renderer.rules.link_open ||
        ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
      md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
        const href = tokens[idx].attrGet('href')
        if (href && href.startsWith('../')) {
          const rel = href.replace(/^(\.\.\/)+/, '')
          const kind = /\.[A-Za-z]+$/.test(rel) ? 'blob' : 'tree'
          tokens[idx].attrSet('href', `https://github.com/ibqy/ddd-arch-demo/${kind}/main/${rel}`)
        }
        return defaultLink(tokens, idx, options, env, self)
      }
    }
  },
  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '演示手册', link: '/05-sharing-playbook' },
      { text: '学习路径', link: 'https://ibqy.github.io/curriculum' },
      { text: 'GitHub', link: 'https://github.com/ibqy/ddd-arch-demo' }
    ],
    sidebar: [
      {
        text: '循序渐进 · 教学路线',
        items: [
          { text: '01 · DDD 四层架构快速指南', link: '/01-ddd-quick-guide' },
          { text: '02 · 聚合根、值对象与领域事件', link: '/02-aggregate-domain-events' },
          { text: '03 · 从需求到领域模型', link: '/03-from-requirements-to-domain' },
          { text: '04 · Spring Modulith 对照', link: '/04-spring-modulith-guide' }
        ]
      },
      {
        text: '分享与复盘',
        items: [
          { text: '05 · 分享演示手册', link: '/05-sharing-playbook' },
          { text: '06 · 踩坑记录与常见误区', link: '/06-pitfalls-and-faq' }
        ]
      }
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/ibqy/ddd-arch-demo' }
    ],
    search: { provider: 'local' },
    outline: false,
    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: { text: '最后更新于' },
    darkModeSwitchLabel: '外观',
    lightModeSwitchTitle: '切换到浅色模式',
    darkModeSwitchTitle: '切换到深色模式',
    sidebarMenuLabel: '文档',
    returnToTopLabel: '回到顶部',
    footer: {
      message: '个人教学项目 · 代码可跑 · 注释记录设计取舍',
      copyright: 'Copyright © 2026 ibqy'
    }
  },
  mermaid: {
    theme: 'base',
    themeVariables: {
      darkMode: false,
      background: '#ffffff',
      primaryColor: '#f8fafc',
      primaryTextColor: '#0f172a',
      primaryBorderColor: '#334155',
      secondaryColor: '#e2e8f0',
      secondaryTextColor: '#0f172a',
      secondaryBorderColor: '#475569',
      tertiaryColor: '#f1f5f9',
      tertiaryTextColor: '#0f172a',
      tertiaryBorderColor: '#64748b',
      lineColor: '#334155',
      textColor: '#0f172a',
      mainBkg: '#f8fafc',
      nodeBorder: '#334155',
      clusterBkg: '#e2e8f0',
      clusterBorder: '#475569',
      defaultLinkColor: '#334155',
      edgeLabelBackground: '#ffffff',
      titleColor: '#0f172a',
      actorBkg: '#e2e8f0',
      actorBorder: '#334155',
      actorTextColor: '#0f172a',
      actorLineColor: '#64748b',
      signalColor: '#334155',
      signalTextColor: '#0f172a',
      labelBoxBkgColor: '#e2e8f0',
      labelBoxBorderColor: '#334155',
      labelTextColor: '#0f172a',
      loopTextColor: '#0f172a',
      noteBorderColor: '#334155',
      noteBkgColor: '#fef9c3',
      noteTextColor: '#0f172a',
      activationBorderColor: '#334155',
      activationBkgColor: '#f1f5f9',
      sequenceNumberColor: '#0f172a',
      classText: '#0f172a',
      fillType0: '#f8fafc',
      fillType1: '#e2e8f0',
      fillType2: '#f1f5f9',
      fillType3: '#e2e8f0',
      fontSize: '18px',
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
    },
    flowchart: {
      htmlLabels: false,
      curve: 'basis',
      nodeSpacing: 48,
      rankSpacing: 56,
      padding: 12,
      useMaxWidth: true
    },
    sequence: {
      mirrorActors: false,
      useMaxWidth: true,
      actorMargin: 24,
      messageMargin: 20,
      diagramMarginX: 16,
      actorFontSize: '16px',
      messageFontSize: '16px',
      noteFontSize: '15px'
    }
  }
}))
