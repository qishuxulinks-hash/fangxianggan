# 方向感 — AI 职业方向匹配与成长规划助手

> 用 15 分钟的情境任务，帮非技术背景求职者缩小职业方向，并给出本周就能执行的第一步。

## 快速开始

1. 访问 [platform.deepseek.com](https://platform.deepseek.com) 注册并获取 API Key
2. 在浏览器中打开 `index.html`
3. 在首页展开「配置 API Key」，粘贴你的 Key 并保存
4. 点击「开始测试」，完成 15 分钟的流程

## 项目结构

```
fangxiangan/
├── index.html    # 主页面（所有页面逻辑）
├── style.css     # 样式表（移动端优先）
├── script.js     # 交互逻辑 + API 调用
├── PRD.md        # 产品需求文档
└── README.md     # 本文件
```

## 技术栈

- 纯 HTML/CSS/JavaScript（零框架依赖）
- DeepSeek API（兼容 OpenAI 格式）
- 可直接部署到 GitHub Pages / Vercel

## 常见问题

**Q: 提示"API 请求失败"？**
- 检查 API Key 是否正确（应以 `sk-` 开头）
- 确认 DeepSeek 账户余额充足
- 如果浏览器提示 CORS 错误，需要配置浏览器扩展或使用本地服务器代理

**Q: 如何部署到线上？**
- GitHub Pages: 将整个文件夹推送到 GitHub 仓库，在 Settings → Pages 中启用
- Vercel: 用 `vercel` CLI 一键部署

## 许可证

MIT
