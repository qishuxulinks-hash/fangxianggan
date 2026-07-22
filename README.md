# 方向感 — AI 职业方向匹配与成长规划助手

> 用交互式情境任务观察你的思考方式，帮你判断更适合哪个互联网岗位，并给出本周就能执行的第一步。

## 快速开始

**1. 获取 API Key**

访问 [platform.deepseek.com](https://platform.deepseek.com) 注册，创建 API Key。

**2. 启动服务**

```bash
cd fangxiangan
DEEPSEEK_API_KEY=sk-你的key python3 server.py
```

**3. 打开页面**

浏览器访问 `http://127.0.0.1:8080`，点击「开始测试」。

> Safari 下如使用 `localhost` 出现 Load failed，请改用 `127.0.0.1` 访问，本地 Python 服务当前主要监听 IPv4。

> 你的 API Key 仅保存在服务器内存中，不会暴露给浏览器。朋友远程使用需要你把项目部署到有独立后端的环境。

## 项目结构

```
fangxiangan/
├── server.py      # 后端代理（保护 API Key）
├── index.html     # 主页面
├── style.css      # 样式表（桌面横版优先）
├── script.js      # 交互逻辑 + 任务引擎 + AI 调用
├── PRD.md         # 产品需求文档
└── README.md
```

## 技术栈

- 前端：纯 HTML/CSS/JavaScript（零框架）
- 后端代理：Python 3 stdlib（零依赖）
- AI：DeepSeek API（通过后端代理调用）

## 分享给朋友

朋友也需要在自己电脑上启动服务（需要各自的 DeepSeek API Key）。如需部署到公网供多人使用，推荐 Vercel + Vercel Function 方案。

## 许可证

MIT
