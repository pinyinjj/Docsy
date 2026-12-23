---
title: "无服务器计算与边缘函数"
date: 2026-12-18
summary: "介绍无服务器计算与边缘计算的区别，结合五类行业应用说明边缘函数如何减少网络往返、回源请求和数据传输，并通过家用源站日志验证 Cloudflare Workers 的请求分流规则。"
tags: ["边缘计算", "Serverless", "Cloudflare", "CDN", "后端", "JavaScript"]
categories: ["技术文档"]
draft: false
---

## 1. 什么是边缘函数

> 边缘函数（Edge Function）是在靠近用户或数据源的计算节点上执行的函数。在网站中，常见的触发条件是收到匹配特定路径的 HTTP 请求。节点可以直接返回响应，也可以继续访问后端服务。

以托管平台为例，开发者上传函数代码并声明触发路径。平台负责分发代码和调度请求。用户访问对应网址时，平台在选定的服务器上执行代码。通常，用户的手机或电脑只负责发出请求和接收结果，无需安装这个函数。

![手机向边缘设备发起请求，边缘设备运行云平台分发的函数，按需查询云端数据](/Docsy/images/edge-function-flow.svg)

*图 1：手机用户、边缘设备与云服务的关系。虚线表示代码分发，实线表示请求和响应。*

图中的边缘设备是平台部署在用户附近的服务器。**无服务器计算（Serverless）** 关注谁负责管理服务器，平台承担运维工作，函数仍会消耗计算资源。**边缘计算（Edge Computing）** 关注计算发生在哪里，例如图中的函数在靠近手机用户的节点上运行。

托管边缘函数通常兼具这两种特征。固定在单个云区域运行的函数也可以由平台全权管理。判断一项任务是否属于边缘计算，关键在于计算位置与用户或数据源的距离。普通服务器在现场处理传感器数据，同样属于边缘计算。在同一台机器上更换编程语言或函数运行时，并不会缩短网络路径。

## 2. 边缘计算的技术演进

内容分发网络（CDN）可以将静态文件缓存到用户附近。随着边缘节点开始执行应用逻辑，开发者还可以决定如何组装页面、处理请求和修改响应。

| 时间 | 技术实践 | 边缘节点的职责 |
| --- | --- | --- |
| 2001 年 | Akamai 和 Oracle 等提交边缘架构及 ESI 相关规范 | 根据标记规则组合页面片段，动态生成页面 |
| 2004 年 | Akamai 开发者指南记录了与 IBM 合作的 EdgeComputing 架构 | 通过 WebSphere 运行 Java Web 应用，企业源站保留核心业务和数据库 |
| 2016 年 12 月 | AWS 发布 Lambda@Edge 预览版 | 在 CloudFront 处理请求或响应时执行开发者关联的函数 |

[Akamai 开发者指南第 6 页的图 2](https://web.eecs.utk.edu/~mbeck/classes/Fall04-distrsys/Akamai_DeveloperGuide_Distributed_Computing.pdf#page=6) 展示了浏览器、分布式边缘服务器和企业源站之间的关系。Lambda@Edge 沿用了这种分工，开发者可以只为请求流程中的某个环节编写函数。

![CloudFront 查询缓存前触发用户请求事件，命中缓存时跳过源站请求和源站响应事件](/Docsy/images/lambda-edge-events.svg)

*图 2：根据 AWS 官方触发事件说明重绘的 Lambda@Edge 请求流程。编号表示可关联函数的位置，绿色箭头表示缓存命中后的返回路径。*

以一次成功的文件读取为例，假设四个位置都关联了函数，且函数未提前生成响应。

- **缓存命中**。CloudFront 先执行用户请求函数（①），再查询缓存。找到有效副本后，直接执行用户响应函数（④），将文件返回给用户。
- **缓存未命中**。CloudFront 执行用户请求函数（①）后查不到有效副本，便在回源前执行源站请求函数（②）。收到源站响应后，先执行源站响应函数（③），再按策略缓存结果，最后执行用户响应函数（④）。

触发位置决定了哪些请求会执行代码。例如，每次读取文件都要验证访问权限时，应在查询缓存前检查。若只在回源时检查，命中缓存的请求就会跳过这一步。

## 3. 应用场景

面向公众的网站通常把函数部署在靠近访问者的网络节点上。工厂和交通设施则可以在现场网关上运行函数，就近处理设备产生的数据。两类场景都需要明确哪些决定可以在本地作出，哪些数据必须由中心系统确认。

![边缘节点就近分流可缩短网络往返时间，缓存和鉴权可减少回源次数，现场聚合可减少上行数据量](/Docsy/images/edge-benefits.svg)

*图 3：上图展示网站请求的处理路径，绿色箭头表示跳过回源。下图展示现场网关如何筛选上传数据。*

假设用户到边缘节点的网络往返时间为 10 ms，用户或节点到源站均为 150 ms。仅计算网络往返时，沿绿色箭头直接响应需要 10 ms，直接访问源站需要 150 ms，经节点串行回源则需要 160 ms。若 10 万次请求中有 8 万次在节点处理完毕，其余各回源一次，源站只需接收 2 万次请求。以上数字均为示意值。

### 3.1 跨境电商的区域分流

消费者从搜索结果进入商品页时，边缘函数优先读取用户已选择的市场和语言。首次访问时，函数可以参考浏览器的语言偏好推荐对应译文，同时保留手动切换入口。语言偏好无法确定收货地区，例如使用中文的消费者也可能选择海外配送。

节点根据本地路由表即可返回目标页面地址。结算时，订单系统仍需根据实际收货地址核算运费，确认可售库存和最终价格。

### 3.2 流媒体的播放授权

直播平台可为订阅用户签发限时播放链接。播放器每次请求视频分片时，边缘函数在查询缓存前检查签名、有效期和授权路径。多名观众可以共享同一份视频缓存，每次访问仍需单独验证权限。

| 请求情况 | 节点处理方式 | 是否访问视频源站 |
| --- | --- | --- |
| 签名无效或链接过期 | 拒绝访问，返回 HTTP 403 | 否 |
| 授权有效，缓存命中 | 直接返回视频分片 | 否 |
| 授权有效，缓存未命中 | 获取视频分片，按策略缓存 | 是 |

如果平台要求取消订阅后立即停止播放，节点还需获取最新的授权状态。只检查链接有效期会留下从取消订阅到链接过期之间的访问窗口。

### 3.3 城市交通的车流统计

路口摄像机在本地完成车辆识别，每当车辆通过检测线时，就向路侧网关发送一条包含车道和时间的事件。网关上的函数按车道和分钟对事件分组，更新本地计数器。每分钟结束后，网关只向交通中心上传各车道的通行数量。

交通中心可以据此分析拥堵趋势，无需为统计车流持续接收原始视频。若还需要回看某次通行过程，则必须另行保留影像，汇总数据无法还原现场。

### 3.4 工业设备的异常监测

工厂的振动传感器持续向现场网关发送读数。每批数据到达时，网关调用函数计算这一批读数的峰值，并与设备配置的阈值比较。正常时只上传统计值，异常时保留对应的原始数据片段，供维护人员排查。

如果规则和存储都在现场，外网中断期间网关仍能记录异常。网络恢复后，网关再按事件编号补传记录，中心系统据此去重，避免同一次异常生成多张维修工单。

### 3.5 企业软件的灰度发布

企业软件上线新版工作台时，可以先让少量客户试用。边缘函数根据已验证的企业标识进行稳定分组，将同一家企业的成员路由到同一版本。相比每次访问都随机选择版本，这种方式能避免同事看到不同的操作界面。

新旧版本分别使用独立的静态资源路径和缓存条目。出现问题时，调整分流规则即可将后续请求切回旧版。已经写入数据库的业务数据不会随路由切换自动恢复，因此两个版本仍需兼容过渡期的数据格式。

## 4. 自建服务器与 Cloudflare 边缘函数协同部署

家里只有一台服务器，也可以让部分请求在 Cloudflare 节点上完成。判断分流是否生效，最直接的办法是给每次请求分配一个编号，然后检查哪些编号出现在家庭源站的访问日志中。

配套示例 [edge-home-demo](https://github.com/pinyinjj/edge-home-demo) 已在 GitHub 公开。项目采用 MIT 许可，包含可独立运行的网页、Worker 源码、部署配置和自动化测试。示例使用独立站点，无需修改现有主站。

### 4.1 请求分流规则

浏览器只需访问站点域名。域名是否开启 Cloudflare 代理，决定了连接是否先进入 Cloudflare 网络。请求到达节点后，平台才会检查路由规则，决定是否执行 Worker。

![浏览器解析代理域名后通过任播连接到 Cloudflare，匹配路由的请求由 Worker 直接响应或经隧道回源](/Docsy/images/worker-routing.svg)

*图 4：公网请求从域名解析到边缘分流的过程。绿色表示直接响应，橙色表示回源。底部的响应头用于核对处理结果，不参与路由决策。*

1. **域名解析**。测试域名开启代理后，DNS 返回 Cloudflare 的任播 IP 地址。浏览器使用这个地址建立连接。
2. **网络选路**。多个数据中心可以宣告相同的 IP 地址。互联网路由系统根据网络路径和策略选择接入节点，实际节点未必是地理距离最近的一个。
3. **路由匹配**。示例配置的路由模式为 `demo.example.com/*`，覆盖该域名下的所有路径。若改为仅匹配 API 路径，首页仍经过 Cloudflare，但不会触发这个 Worker。
4. **函数分流**。Worker 可以直接构造响应，也可以调用 `fetch(request)` 继续请求源站。在示例的公网配置中，Cloudflare Tunnel 将回源请求送到家用服务器。家中的连接器主动建立出站连接，因此家庭网络无需公网 IP。

示例需要分别部署两份代码。**Cloudflare Workers 运行分流逻辑，自建服务器运行主站业务。** 配置隧道只能打通回源通道，Cloudflare 不会自动将源站代码部署到边缘节点。

| 项目文件 | 运行或使用位置 | 职责 |
| --- | --- | --- |
| [worker.js](https://github.com/pinyinjj/edge-home-demo/blob/main/worker.js) | Cloudflare Workers | 检查请求方法和路径，直接响应或转发请求 |
| [origin.js](https://github.com/pinyinjj/edge-home-demo/blob/main/origin.js) | 自建服务器 | 提供首页和时间接口，记录回源请求 |
| wrangler.toml | 执行部署命令的计算机 | 为 Wrangler 指定 Worker 入口文件和路由 |
| local.js 和 test.js | 本地开发环境 | 启动模拟环境或运行自动化测试，无需部署 |

**下面是部署到 Cloudflare Workers 的完整代码**，对应项目中的 `worker.js`。访问边缘状态时，Worker 直接生成响应。访问源站时间时，Worker 调用 fetch 将请求交给自建服务器上的 origin.js 处理。自定义响应头 `X-Handled-By` 用于标明谁生成了响应。

```javascript
export default {
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const headers = { "Cache-Control": "no-store", "X-Handled-By": "edge" };
    if (request.method !== "GET") {
      return new Response("GET only", { status: 405, headers: { ...headers, Allow: "GET" } });
    }
    if (path === "/edge/status") {
      return Response.json({ edge: "ready" }, { headers });
    }
    if (path === "/blocked") {
      return new Response("Blocked", { status: 403, headers });
    }
    const response = await fetch(request);
    const result = new Response(response.body, response);
    result.headers.set("X-Worker-Route", "forward");
    return result;
  }
};
```

| 请求路径 | 客户端收到的响应头 | 含义 |
| --- | --- | --- |
| GET /edge/status | `X-Handled-By: edge` | Worker 直接生成响应 |
| GET /api/time | `X-Handled-By: home` 和 `X-Worker-Route: forward` | 家庭源站生成响应，Worker 转发给客户端 |

转发时，Worker 保留源站设置的 home 标记，再添加 forward 标记。即使源站返回 404，客户端也能看到这两个字段。固定路径的拒绝规则仅用于演示，实际业务仍需独立验证访问权限。

### 4.2 使用 Miniflare 验证分流逻辑

> Miniflare 是 Cloudflare Workers 的本地开发和测试工具。它负责加载 Worker 脚本、配置本地请求入口和上游地址，并启动 workerd 进程。workerd 是实际执行函数代码、提供 Workers 运行时接口的引擎。

示例把边缘节点和家庭源站放在同一台计算机上。测试请求先进入 Miniflare 创建的本地入口。Worker 可以直接生成响应，也可以将请求转发给本机的 HTTP 源站。只有转发的请求才会出现在源站日志中。

**本节的六次请求均在本机完成。** 测试没有向 Cloudflare 发布函数，也没有经过公网边缘节点或 Cloudflare Tunnel，因此无法据此判断就近调度是否生效或网络延迟降低了多少。

项目使用 Node.js 24.14 或更高版本。解压后在项目目录执行以下命令，无需 Cloudflare 账号。

```bash
npm ci
npm test
```

测试程序为每次请求分配唯一的查询参数 id，用于核对源站日志。示例响应禁用缓存，便于单独观察函数的分流行为。

| 编号 | 请求 | 本地实测状态码 | 生成响应的组件 | 源站日志 |
| --- | --- | --- | --- | --- |
| A | GET / | 200 | 家庭源站 | 有 |
| B | GET /edge/status | 200 | 边缘运行时 | 无 |
| C | GET /blocked | 403 | 边缘运行时 | 无 |
| D | GET /api/time | 200 | 家庭源站 | 有 |
| E | POST /api/time | 405 | 边缘运行时 | 无 |
| F | GET /missing | 404 | 家庭源站 | 有 |

本地测试中，源站只收到 A，D 和 F 三次请求。对比 D 与 E 可见，同一路径也可以按请求方法分流。对比 C 与 F 可见，仅凭错误状态码无法判断请求是否到达源站。

手动复核时，在两个终端分别运行 `npm start` 和 `npm run dev`。前者启动源站，后者启动本地边缘入口。在第三个终端访问两个地址。

```bash
curl -i "http://127.0.0.1:8787/edge/status?id=local-B"
curl -i "http://127.0.0.1:8787/api/time?id=local-D"
```

两次请求都应返回 HTTP 200。检查响应头 `X-Handled-By`，前者为 edge，后者为 home。源站终端应只记录 local-D。边缘状态正常仅说明函数能够响应，无法证明家中服务器在线。

### 4.3 公网接入

公网验证需要已接入 Cloudflare 的域名和独立测试子域名。以下以 demo.example.com 为例。所列步骤会公开演示页面，隧道只应指向示例端口，避免暴露家庭管理后台。

1. **启动源站**。在自建服务器的项目目录执行 `npm start`，启动 origin.js，确认本机可访问 http://127.0.0.1:8789/api/time。
2. **连接隧道**。按 [Cloudflare Tunnel 配置指南](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/) 创建隧道，在源站同一台主机运行 cloudflared。添加公开应用路由，将测试子域名映射到 http://127.0.0.1:8789。连接令牌仅保存在部署环境。
3. **配置分流**。保留隧道创建的代理 DNS 记录。在 `wrangler.toml` 中启用示例路由，将 demo.example.com/* 和 example.com 分别替换为实际路由和所属域名。确认 Worker 名称与已有服务不冲突。
4. **发布函数**。在开发机的项目目录执行以下命令。Wrangler 根据配置中的 `main = "worker.js"` 确定入口。最后一条命令将 worker.js 发布到 Cloudflare 并绑定路由，origin.js 仍在自建服务器上运行。

```bash
npx wrangler login
npx wrangler deploy --dry-run
npx wrangler deploy
```

线上验收时，将本地边缘入口替换为测试域名的 HTTPS 地址，使用新编号重复六次请求。核对响应头和源站日志，确认只有首页、时间查询和未知路径回源。若站点已有强制缓存规则，应先对测试路径绕过缓存。

以上实测数据来自本地运行时。公网隧道、实际执行地区和家庭上行带宽变化均需在部署后另行验证。测试结束后，先撤销演示站点的公开入口，再清理专用路由和测试函数。


---

## 参考文档

- [W3C：Edge Architecture Specification 1.0](https://www.w3.org/TR/edge-arch/)
- [W3C：ESI Language Specification 1.0](https://www.w3.org/TR/esi-lang/)
- [Akamai：EdgeComputing 架构原图（第 6 页，图 2）](https://web.eecs.utk.edu/~mbeck/classes/Fall04-distrsys/Akamai_DeveloperGuide_Distributed_Computing.pdf#page=6)
- [AWS：Lambda@Edge 预览版公告](https://aws.amazon.com/blogs/aws/coming-soon-lambda-at-the-edge/)
- [AWS：CloudFront 触发事件与 Lambda@Edge 官方架构图](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html)

- [Cloudflare Workers 执行位置配置](https://developers.cloudflare.com/workers/configuration/placement/)
- [Cloudflare Miniflare 本地测试说明](https://developers.cloudflare.com/workers/testing/miniflare/)
- [Cloudflare workerd 开源运行时](https://github.com/cloudflare/workerd)
- [技术爬爬虾：边缘函数中转 Gemini API 视频教程](https://www.youtube.com/watch?v=SnNDCgfKHyA)
- [Cloudflare DNS 代理状态与任播地址](https://developers.cloudflare.com/dns/proxy-status/)
- [Cloudflare Workers 路由配置](https://developers.cloudflare.com/workers/configuration/routing/routes/)
- [Cloudflare Tunnel 工作原理](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)
- [Cloudflare Tunnel 公开应用配置](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/create-remote-tunnel/)
