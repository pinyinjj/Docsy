---
title: "从代码到人眼：不同分辨率的等效字号校准实践"
date: 2026-12-11
summary: "剖析高分辨率拼接位图嵌入文档与 A4 版心后字体视觉大小变异的成因，给出基于展示宽度的等效字号折算公式、两组实测对比示例及自动化生成约束方案。"
tags: ["前端", "实用工具", "Python", "Markdown"]
categories: ["踩坑记录", "技术文档"]
weight: 10
draft: false
---

在撰写技术文档并导出为网页或 A4 PDF 时，经常会遇到一个反直觉的排版问题：几张插图在 Markdown 规范或绘图脚本里都统一写了 13px 字号上限，但最终渲染出来却大小不一——窄图上的标注清晰甚至偏大，而多列拼接的高分辨率 PNG 宽图，文字却小到几乎看不清，导致整篇文档的插图出现明显的**视觉字号变异**。

出现这一现象的原因在于，文档规范约束的是版心呈现的**等效视觉字号**，而非位图自身的绝对像素高度。当不同宽度的插图被排版引擎等比压缩或拉伸到同一版心宽度（A4 版心约 672px）时，相同的代码 px 参数就会映射到截然不同的最终视觉尺寸：

<img src="/Docsy/images/font-scaling-paradox.svg" alt="相同 13px 设定在不同原图宽度下渲染出 20px 与 7px 的视觉反差" style="display: block; width: 100%; max-width: 672px; height: auto;" />

*图 1：同一 672px 文档版心下，MD 文档中均按 13px 设定参数时，437px 窄图会被等比放大至视觉 20px，而 1248px 宽图则被压缩至视觉 7px，形成显著的字体大小反差。*

## 1. 问题现象与成因分析

### 1.1 等效版式字号与物理像素的错位

绝大多数文档排版规范（例如项目中的 AGENTS.md）对插图字号设定上限（如 13px）时，约束的对象并非位图画布上的原始像素高度，而是图像在最终阅读介质中渲染后的**等效版式字号**。

> **等效版式字号**是指：高分辨率位图在网页正文栏或 A4 PDF 版心内按比例等比缩放后，文字在标准 96 DPI 逻辑坐标系下实际呈现出来的视觉像素高度。

以最常见的 A4 纵向文档为例，标准纸张宽度为 210mm（约 8.27in），扣除左右页边距后，正文有效版心宽度通常约为 7.0in。在浏览器打印引擎与 CSS 标准的 96px/in 换算基准下，A4 版心的等效逻辑宽度恰好为：

$$W_{\text{layout}} = 7.0 \times 96 = 672\text{ px}$$

当一张原始总宽为 $W_{\text{img}}$（且 $W_{\text{img}} > W_{\text{layout}}$）的 PNG 宽图被插入文档时，排版引擎（如 CSS 的 max-width: 100% 或 PDF 导出管线）会将其等比压缩至 672px 宽。此时，图中位图文字的实际视觉字号 $S_{\text{eff}}$ 会与图像本身一起按相同比例缩放：

$$S_{\text{eff}} = S_{\text{raw}} \times \frac{W_{\text{layout}}}{W_{\text{img}}} = S_{\text{raw}} \times \frac{672}{W_{\text{img}}}$$

如果在生成 1000px 以上的宽图时，仍然机械地直接传入 `font_size = 13` 像素，就会导致文字随着画布一起被“无差别腰斩”，这就是插图字号在不同拼图宽度下忽大忽小、甚至糊成一团的根本原因。

### 1.2 典型宽图缩放实测表现

在一组霍夫圆检测实验文档的插图制作中，3 张核心参考图均采用 3 列横向拼接布局，原图总宽度远超 672px 版心基准。其中 `reference_hough_comparison.png` 与 `reference_circle_param_tuning.png` 规格完全一致（同为 3 列 × 360px，总宽 1084px），缩放规律相同，因此按宽度合并为两类**未做字号折算**的实测基线，并在每张图下方说明其字号衰减参数：

**1) 1084px 规格拼图：`reference_hough_comparison.png` 与 `reference_circle_param_tuning.png`（3 列 × 360px）**

<img src="/Docsy/images/hough-comparison-1084-raw-13px.png" alt="1084px 规格拼图未折算字号的实测缩放效果" style="display: block; width: 100%; max-width: 672px; height: auto;" />

*图 2：3 列 × 360px 横向拼图（总宽 1084px）直接采用 13px 原始字号，并在 672px 版心约束下的实测缩放表现。*

- **原始位图字号**：13px
- **缩放至 672px 后的等效字号**：$13 \times \frac{672}{1084} \approx 8.1\text{px}$
- **视觉可读性表现**：明显偏小，小字、参数数字与正文基线失衡，辨识吃力

**2) 1444px 规格拼图：`reference_inspection_hough.png`（3 列 × 480px）**

<img src="/Docsy/images/inspection-hough-1444-raw-13px.png" alt="reference_inspection_hough.png 未折算字号的实测缩放效果" style="display: block; width: 100%; max-width: 672px; height: auto;" />

*图 3：高清质检 3 列 × 480px 横向拼图（总宽 1444px）直接采用 13px 原始字号，并在 672px 版心约束下的实测缩放表现。*

- **原始位图字号**：13px
- **缩放至 672px 后的等效字号**：$13 \times \frac{672}{1444} \approx 6.0\text{px}$
- **视觉可读性表现**：不到 13px 的一半，标题与角标几乎不可读

由于两类插图宽度分别为 1084px 与 1444px，即便是同一套脚本参数绘制出来的图，排进同一篇文档后，视觉字号却分别变成了 8.1px 与 6.0px，造成严重的排版割裂感。

### 1.3 浏览器 Markdown 渲染宽度对字体的影响

上述等效字号公式的前提是“图片展示宽度稳定等于 672px”。在打印导出 A4 PDF 时，该前提自然成立；但在浏览器渲染 Markdown（如 Hugo/Docsy、GitHub、VitePress 等站点）时，标准图片语法 `![Alt](url)` 编译出的 `<img>` 标签通常只附带 `max-width: 100%; height: auto;` 约束。这意味着图片的实际渲染宽度取决于当前浏览器正文栏宽度 $W_{\text{container}}$ 与原图宽度 $W_{\text{img}}$ 中的较小值，即 $W_{\text{render}} = \min(W_{\text{img}}, W_{\text{container}})$，**最终人眼看到的字号也会随浏览器渲染宽度实时变化**：

$$S_{\text{eff}} = S_{\text{raw}} \times \frac{\min(W_{\text{img}}, W_{\text{container}})}{W_{\text{img}}}$$

以按 672px 版心校准好的两张 PNG（1084px 配 20px 位图字号、1444px 配 26px 位图字号）为例，在不同渲染宽度下的实际字号表现如下：

| 渲染环境与正文栏宽度 $W_{\text{container}}$ | 1084px 校准图（20px 原字） | 1444px 校准图（26px 原字） | 实际版面与字体表现 |
| :--- | :--- | :--- | :--- |
| A4 PDF / 锁定版心（672px） | 宽 672px，等效约 12.4px | 宽 672px，等效约 12.1px | 双图等宽对齐，视觉字号稳定落在 12px ~ 13px |
| 常规 1080p 浏览器 Markdown（约 900px） | 宽 900px，等效约 16.6px | 宽 900px，等效约 16.2px | 随正文栏拉宽同步放大，双双突破 13px 上限 |
| 2K 全屏浏览器 Markdown（约 1300px） | 宽 1084px，字号 20.0px | 宽 1300px，等效约 23.4px | 1084px 图按 `1:1` 显示且右侧留白，1444px 图撑满整栏且字号反超前者 |

由此可见，如果只依赖浏览器 Markdown 默认的 `max-width: 100%`：

1. **同一张图在不同浏览器窗口下的字号并不固定**：窗口越宽（正文栏越大），同一张插图里的文字就越粗大，甚至明显大过页面本身的 16px 正文段落。
2. **多图宽度参差与字号反超**：当 `.td-content` 正文栏宽于 1084px 而窄于 1444px 时，1084px 的图右侧会留出一截空白，1444px 的图则会撑满整栏；结果不仅两张图右边缘参差不齐，原图更宽的 1444px 插图反而呈现出更大的字号（23.4px > 20.0px）。

因此，**仅靠位图脚本放大字号是不够的**，必须同时在文档渲染端将插图展示宽度锁定在目标版心（max-width: 672px），才能让浏览器 Markdown 全屏浏览与 A4 PDF 导出都严格落在 12px ~ 13px 的可控区间内。

## 2. 工程改进与校准效果

### 2.1 动态字号与栏高折算公式

为了在不牺牲检测图像原始分辨率（如保持 360×220 和 480×270 细节不降采样）的前提下，彻底消除不同宽度拼图之间的字体大小变异，应当以目标等效字号 $S_{\text{target}} \in [12, 13]\text{ px}$（推荐取中心值 12.5px）反向推导位图绘制字号：

$$S_{\text{raw}} = \text{round}\left(12.5 \times \frac{W_{\text{img}}}{672}\right)$$

代入前述两种拼图宽度进行验证：

1. **针对 1084px 宽图**：$12.5 \times \frac{1084}{672} \approx 20.16$，取整为 20px。缩放到 672px 版心后，等效字号为 $20 \times \frac{672}{1084} \approx 12.4\text{px}$。
2. **针对 1444px 宽图**：$12.5 \times \frac{1444}{672} \approx 26.86$，工程上可取 26px 或 27px。若保守取 26px 留出安全余量，缩放到 672px 版心后的等效字号为 $26 \times \frac{672}{1444} \approx 12.1\text{px}$。

与此同时，标题栏高度 $H_{\text{header}}$ 与内边距也必须随 $S_{\text{raw}}$ 等比例联动放大（例如 $H_{\text{header}} \approx 1.75 \times S_{\text{raw}}$），避免字号放大后文字被固定高度的标题栏裁切。

### 2.2 校准后实测效果对比

按上述公式对 1.2 节中的两类拼图重新生成后（检测面板本身的 360×220 与 480×270 分辨率保持完全不变），本文已为图 2 ~ 图 5 统一施加了 `width: 100%; max-width: 672px;` 展示约束。无论在 2K 全屏网页还是 A4 PDF 中，四张图都会锁定在相同的 672px 宽度下进行渲染，可直接对比前文图 2、图 3 的字体清晰度与尺度一致性；文末同时额外提供了一组未加宽度约束的浏览器 Markdown 默认渲染对比（图 6），便于直观验证渲染宽度对字号的直接影响：

**1) 1084px 拼图校准效果（对比前文图 2）**

<img src="/Docsy/images/hough-comparison-1084-scaled-20px.png" alt="1084px 宽图折算 20px 位图字体后的清晰效果" style="display: block; width: 100%; max-width: 672px; height: auto;" />

*图 4：保持 360×220 检测画面不变，将顶栏字号折算为 20px 并同步增高栏高 (35px) 后的效果，锁定 672px 版心后等效视觉字号约为 12.4px，清晰饱满且未超过 13px 上限。*

**2) 1444px 拼图校准效果（对比前文图 3）**

<img src="/Docsy/images/inspection-hough-1444-scaled-26px.png" alt="1444px 宽图折算 26px 位图字体后的清晰效果" style="display: block; width: 100%; max-width: 672px; height: auto;" />

*图 5：保持 480×270 检测画面不变，将顶栏字号折算为 26px 并同步增高栏高 (46px) 后的效果，锁定 672px 版心后等效视觉字号约为 12.1px，不仅宽度与图 4 完全对齐，视觉字号尺度也保持一致。*

**3) 浏览器 Markdown 默认渲染情形（不锁定 672px，直接对比图 5）**

下面使用标准 Markdown 语法 `![...](/Docsy/images/inspection-hough-1444-scaled-26px.png)` 直接嵌入与图 5 完全相同的 PNG 文件，不附加 `max-width: 672px` 约束。在桌面浏览器（正文栏宽于 672px）下可直观看到：随着渲染宽度变宽，同一张图的文字会同步变大并超出 13px；拖动改变浏览器窗口宽度时，图 6 的字号会随之实时伸缩，而上方图 5 始终稳定不变。

![1444px 校准图在浏览器 Markdown 默认渲染下的宽度与字号变化](/Docsy/images/inspection-hough-1444-scaled-26px.png)

*图 6：与图 5 为完全相同的 1444px PNG 原图，仅改用浏览器 Markdown 默认图片语法（未限制 672px 上限）。在宽屏浏览器中渲染宽度放大，导致字号同步增大并突破 13px，直观印证“渲染宽度直接决定最终视觉字号”。*

下方演示动画直观记录了在当前页面缩放窗口或视口宽度时，锁定 `max-width: 672px` 渲染范围（图 5）与未锁定范围（图 6）在图片宽度与视觉字号上的动态变化对比：

{{< webm src="webm/zoom_animation.webm" width="672" >}}

*动画 1：当前页面视口缩放演示——锁定 672px 渲染上限后，插图宽度与视觉字号保持恒定；未锁定的默认 Markdown 插图则随容器宽度实时放大或缩小。*

### 2.3 文档渲染端宽度锁定

为防止宽屏网页因容器大于 672px 而导致折算后的高分插图反向放大越界，需要在 HTML 标签或全局 CSS 中同时绑定展示宽度上限：

```html
<!-- 单图嵌入：在移动设备上自适应 100%，在宽屏桌面端与 A4 打印时锁定 672px -->
<img src="/Docsy/images/example.png"
     alt="示例插图"
     style="display: block; width: 100%; max-width: 672px; height: auto;" />
```

若希望整站文档插图统一步调，也可在项目样式表中为正文图片统一约束：

```css
.td-content img {
    display: block;
    width: 100%;
    max-width: 672px;
    height: auto;
}
```

### 2.4 Python 位图拼接自适应实现

在基于 Pillow 生成多面板对比图时，建议将版心等效字号换算封装为纯函数，在初始化画布后自动计算标题栏字号、角标字号与栏高：

```python
def calc_scaled_typography(
    img_width: int,
    layout_width: int = 672,
    target_px: float = 12.5,
    max_effective_px: float = 13.0,
) -> tuple[int, int, int]:
    """根据拼图总宽与版心宽度，计算安全且视觉一致的位图字号与栏高。"""
    raw_font_px = round(target_px * img_width / layout_width)
    # 防止四舍五入后超出最大等效字号上限
    max_raw_px = int(max_effective_px * img_width / layout_width)
    header_font_px = min(raw_font_px, max_raw_px)

    # 图内次级角标按主字号 0.88 倍缩放，并保底不低于 10px
    overlay_font_px = max(10, round(header_font_px * 0.88))
    header_height_px = max(24, round(header_font_px * 1.75))
    return header_font_px, overlay_font_px, header_height_px
```

通过这一函数，无论是 2 列窄图、3 列 1084px 拼图还是 3 列 1444px 拼图，配合 `max-width: 672px` 的容器约束后，在网页与 A4 PDF 中呈现出的文字大小都会严格收敛在 12px ~ 13px 的舒适阅读区间内。

### 2.5 AI 生成插图的提示词约束

如果文档插图是由自动化脚本或 AI Agent 根据指令生成，仅仅在项目规范里写“插图字号不得超过 13px”往往会诱发模型按原图绝对像素硬编码 `font_size = 13`。因此，必须在任务提示词（如 TASK_3 提示词或工作流规则文件）中显式补全等效折算与展示宽度约束：

```text
PNG 拼图必须按成图展示宽度（A4 版心约 672px）折算位图字号（即 位图字号 <= 13 * 图宽 / 672，
建议按 round(12.5 * 图宽 / 672) 设置并同步联动栏高，使缩放后等效字号稳定在 12-13px），
并在文档嵌入时约束展示宽度上限（width: 100%; max-width: 672px），
严禁在 1000px+ 宽图上直接使用 13px 位图字体导致过小，或未设 max-width 导致宽屏网页字号越界。
```

通过将“物理像素折算”与“渲染版心锁定”同时写入生成契约，即可从源头上杜绝插图文字缩放失真、跨图字号变异以及宽屏反向越界问题。
