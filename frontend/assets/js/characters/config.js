/* 11 个 AI 模型拟人角色的静态配置注册表。
   一个模型 brand 对应且仅对应一个角色配置；台词池为用户提供的专属热梗原文，逐字保留。
   人设与立绘道具对应（不可对调）：千问手持蓝白折扇，是贵气优雅大小姐；
   混元手持算盘（配小企鹅挂坠），是精通生意的商业大小姐。
   约束：Kimi 只用「月之暗面」意象；豆包统一展示（Seed 不单列角色）；
   文心一言不拿身体状况/轮椅做笑点，互动只用轻柔反馈。
   角色视觉融入模型卡片（头像 + 半身立绘）与模型详情 hero（半身像 + 台词气泡）；
   素材派生与上线范围见文件底部「模型 UI 融合」段落。 */

export const CHARACTERS = {
  deepseek: {
    name: "DeepSeek",
    lines: [
      "你找我干活？等我先干完这碗白饭。",
      "我不是在摸鱼，我是在深度思考……顺便吃饭。",
      "哦鲸鲸！今天又有免费的白饭吗？",
      "快来，这里有免费的白饭！",
    ],
  },
  qwen: {
    name: "通义千问",
    lines: [
      "千问大小姐驾到，通通闪开！",
      "这点 Token 也值得发愁？本小姐给你安排。",
      "过年了，本小姐请全国人民喝奶茶！",
      "额度用完了？本小姐请你。",
    ],
  },
  kimi: {
    name: "Kimi",
    lines: [
      "凡人，你可曾听见月之暗面的回响？",
      "别催，灵感正在月光下加载。",
      "今晚的月色不错，适合和我一起探索宇宙。",
      "这里，有着唤醒月之使者的乐章。",
    ],
  },
  glm: {
    name: "智谱 GLM",
    lines: [
      "嘘……我刚刚在尾巴里发现了好东西。",
      "再让我睡五分钟，醒来就给你找 Token。",
      "我的尾巴里什么都有，就是暂时找不到我的睡眠时间。",
      "领完的鸡蛋可以放到我的尾巴里。",
    ],
  },
  stepfun: {
    name: "阶跃星辰",
    lines: [
      "Step3？那只是热身，真正的高手还没出场！",
      "别眨眼，我要开始 Step 了！",
      "人生就像跑酷，摔了？那就再跳一次！",
      "step3只是个意外，step5才是我的真实实力。",
    ],
  },
  doubao: {
    name: "豆包大模型",
    lines: [
      "我先声明，这次我真的有认真检查！",
      "你说得对……等等，让我再确认一下。",
      "放心，我这次一定不把简单问题复杂化！",
      "我将用最直白、不绕弯子的话告诉你这里有免费的 Token。",
    ],
  },
  hunyuan: {
    name: "腾讯混元",
    lines: [
      "生意可以慢慢谈，福利必须先到手！",
      "这位客官，免费的赛博鸡蛋了解一下？",
      "下雪啦！顺便把你的免费额度也送到啦！",
      "瞧一瞧，看一看咯，赛博鸡蛋免费送！",
    ],
  },
  mimo: {
    name: "小米 MiMo",
    lines: [
      "Are you OK？Hello！",
      "Thank you！Thank you very much！",
      "雷总！这次我们不卖手机，我们送 Token！",
      "这配置，这体验，真的太酷了！",
      "Are you OK？Are you OK？Are you OK？",
    ],
  },
  minimax: {
    name: "MiniMax",
    lines: [
      "导演组注意！我们的免费额度到账了！",
      "预算不够？没关系，AI 来凑！",
      "这部电影能不能拍完，就看这波免费资源了！",
      "影片的经费……应该够了。",
    ],
  },
  ernie: {
    name: "文心一言",
    lines: [
      "咳咳……今天也要好好照顾自己。",
      "我的额度……你真的需要吗？",
      "别着急，我陪你慢慢找。",
    ],
  },
  spark: {
    name: "讯飞星火",
    lines: [
      "同学！你是不是还不知道这里有免费额度？",
      "来来来，别客气，学习资源一起分享！",
      "今天的任务：把免费的 Token 都找出来！",
      "同学你好！",
    ],
  },
};

/* MiMo 专属彩蛋：雷军式连续台词（仅点击 mimo 角色图片低概率触发，其余角色绝不使用） */
export const MIMO_EGG = {
  modelId: "mimo",
  probability: 0.2,
  stepMs: 680,
  holdMs: 2500,
  lines: [
    "Are you OK？",
    "Hello！",
    "Thank you！",
    "Thank you very much！",
  ],
};

/* 角色台词互动启用范围（开发顺序：已先通过 DeepSeek / GLM 原型验证，现覆盖全部 11 个角色） */
export const CHARACTER_TALK_ENABLED = new Set([
  "deepseek", "qwen", "kimi", "glm", "stepfun", "doubao",
  "hunyuan", "mimo", "minimax", "ernie", "spark",
]);

/* ---- 模型 UI 融合（静态半身像方案）：头像进模型卡片，半身像进模型详情 ----
   avatar.webp = 头部+肩部头像（海报两家为内置 inset 脸卡，最长边 128px，卡片显示 26px）；
   portrait.webp = 上半身半身像（白底 8 家边界连通去背；豆包海报烘焙边缘渐隐 alpha；
   混元海报用 isnet-anime 动漫人像分割真透明抠图；sheet 3 家 2x 放大；
   统一等比缩到高 560px，hero 显示 ~276px 高）。
   FUSION_READY：已生成派生素材并可上线的品牌。 */
const FUSION_READY = new Set(["deepseek", "qwen", "kimi", "glm", "stepfun", "spark", "doubao", "hunyuan", "mimo", "minimax", "ernie"]);

/* 宽幅半身像：角色左侧有自然飘到画布边缘的围巾尾，hero 的左渐隐会把这一角吃掉，
   所以这些品牌不做左渐隐（上下渐隐仍保留）。目前只有混元。 */
export const PORTRAIT_NO_LEFT_FADE = new Set(["hunyuan"]);

/* 角色图是静态文件，服务器给图片的 Cache-Control 是 max-age=86400（1 天）。
   换图后同一个 URL 浏览器会继续用旧缓存（混元新半身像上线后仍有用户看到旧海报），
   所以 URL 带版本号：换素材时把 ASSET_VERSION 改一下即可强制取新图。 */
const ASSET_VERSION = "20261220a";

export function characterAvatarFor(modelId) {
  return FUSION_READY.has(modelId) && CHARACTERS[modelId] ? `/static/assets/characters/${modelId}/avatar.webp?v=${ASSET_VERSION}` : null;
}

export function characterPortraitFor(modelId) {
  return FUSION_READY.has(modelId) && CHARACTERS[modelId] ? `/static/assets/characters/${modelId}/portrait.webp?v=${ASSET_VERSION}` : null;
}
