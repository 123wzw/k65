## 1. 架构设计

```mermaid
graph TD
    Browser["浏览器"] --> WebUSB["WebUSB API"]
    WebUSB --> Device["脑电波头环设备"]
    Browser --> TFJS["TensorFlow.js"]
    TFJS --> Model["预训练专注度模型"]
    Browser --> Canvas["Canvas 2D API"]
    Canvas --> Aura["专注光环渲染"]
    Browser --> UI["UI 界面"]
    UI --> TrendChart["趋势图"]
```

## 2. 技术描述

- **前端框架**：原生 HTML + CSS + JavaScript（轻量级，无框架依赖）
- **构建工具**：无需构建，直接在浏览器运行
- **机器学习**：TensorFlow.js @latest（CDN 加载）
- **设备通信**：WebUSB API（浏览器原生支持）
- **可视化**：Canvas 2D API（专注光环）、原生 Canvas（趋势图）
- **字体**：Google Fonts CDN（JetBrains Mono、Inter）

## 3. 文件结构

| 文件路径 | 用途 |
|----------|------|
| index.html | 主页面 HTML 结构 |
| css/style.css | 样式文件 |
| js/device.js | WebUSB 设备连接与数据接收 |
| js/model.js | TensorFlow.js 模型加载与推理 |
| js/aura.js | Canvas 专注光环渲染 |
| js/app.js | 主应用逻辑，整合各模块 |

## 4. 核心模块说明

### 4.1 设备连接模块 (device.js)

```typescript
interface EEGDevice {
  connect(): Promise<void>;
  disconnect(): void;
  onData(callback: (data: number[]) => void): void;
  isConnected(): boolean;
}
```

- 功能：WebUSB 设备扫描、连接、数据流解析
- 支持模拟数据模式（无设备时演示用）

### 4.2 模型推理模块 (model.js)

```typescript
interface FocusModel {
  load(): Promise<void>;
  predict(eegData: number[]): Promise<number>;
}
```

- 功能：加载 TensorFlow.js 模型、预处理 EEG 数据、输出 0-100 专注度分数
- 内置模拟模型（真实模型加载失败时降级使用）

### 4.3 光环渲染模块 (aura.js)

```typescript
interface FocusAura {
  init(canvas: HTMLCanvasElement): void;
  update(focusScore: number): void;
  render(): void;
}
```

- 功能：多层光环绘制、粒子效果、颜色/大小动态变化
- 使用 requestAnimationFrame 实现 60fps 流畅动画

## 5. 数据流程

```mermaid
sequenceDiagram
    participant Device as 脑电波设备
    participant WebUSB as WebUSB
    participant App as App Logic
    participant Model as TF.js Model
    participant Canvas as Canvas Renderer
    
    Device->>WebUSB: EEG 原始数据
    WebUSB->>App: 解析后数据数组
    App->>Model: 输入 EEG 数据
    Model->>App: 专注度分数 (0-100)
    App->>Canvas: 更新分数
    Canvas->>Canvas: 渲染动态光环
```
