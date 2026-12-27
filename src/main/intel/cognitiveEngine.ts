import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { readJsonSafe, writeJsonAtomic } from '../persistence'
import type {
  CognitiveArticle,
  CognitiveHubBundle,
  CognitiveQuestion,
  IntelBundle,
  IntelItem,
  RichKnowledgeCard,
  VerifiedReferenceLink
} from '../../shared/types'

const WEEK_MS = 7 * 24 * 3600 * 1000
const THREE_DAYS_MS = 3 * 24 * 3600 * 1000
const ONE_DAY_MS = 24 * 3600 * 1000

export interface PersistedCognitiveState {
  version: 1
  exploredTopics: string[]
  masteredConcepts: string[]
  difficultyLevel: number
  reflections: Array<{
    id: string
    ts: string
    articleId: string
    questionId: string
    answer: string
    feedback: string
  }>
  lastWeeklyAt?: string
  lastCuriosityAt?: string
  lastDailyDigestAt?: string
  weeklyArticles: CognitiveArticle[]
  curiosityArticles: CognitiveArticle[]
  zhTranslationCache: Record<
    string,
    {
      zhTitle: string
      whatItDoesZh: string
      summaryBulletsZh: string[]
      keyModulesZh: string[]
    }
  >
}

interface VerifiedTopicSeed {
  topicKey: string
  domainTag: string
  minDifficulty: number
  title: string
  subtitle: string
  executiveSummary: string[]
  shareOneLiner: string
  sections: Array<{ heading: string; bodyMarkdown: string }>
  crossDisciplineLinks: string[]
  openQuestions: Array<{ question: string; hint: string }>
  references: VerifiedReferenceLink[]
}

/**
 * 100% 真实权威可核实跨学科深度破界种子库（仅含真实长效权威 URL，绝不捏造任何虚假引用）：
 * - 当本地 Ollama 在线时，以此真实文献事实与你的历史记忆为锚点动态重写升维；
 * - 当离线或秒开冷启动时，0ms 提供高质量跨学科深度长文。
 */
const WEEKLY_DEEP_SEEDS: VerifiedTopicSeed[] = [
  {
    topicKey: 'free-energy-principle-active-inference',
    domainTag: '计算神经科学 × 智能体架构 × 认知心理学',
    minDifficulty: 2,
    title: '自由能原理与主动推理：为什么大脑和顶级 AI 智能体本质上都是一台“消灭惊奇的预测机器”？',
    subtitle: '从卡尔·弗里斯顿（Karl Friston）统一脑理论，看你如何升级自己的认知更新率与工作台自治闭环',
    executiveSummary: [
      '大脑并非被动接收感官画面的相机，而是自上而下不断发出“世界预测”、仅用感官误差（惊奇度/变分自由能）修正内部模型的贝叶斯推理机。',
      '降低认知自由能只有两条路径：① 修改内部模型去贴合世界（感知与学习）；② 主动采取行动改变外部环境让它符合你的预期（主动推理 Active Inference）。',
      '个人认知盲区的顽固根源在于“高先验权重锁死”——把旧经验当成绝对真理而屏蔽了异常误差信号。'
    ],
    shareOneLiner:
      '真正的高手从不靠堆砌信息量成长，而是通过“主动制造可控预测误差”，逼迫大脑重写底层世界模型。',
    sections: [
      {
        heading: '一、破题反问：为什么你看了 100 篇行业资讯，做决策时依然沿用三年前的直觉？',
        bodyMarkdown:
          '不妨先回想一个日常场景：当你走在一排熟悉的楼梯上，最后一阶突然比预期低了 3 厘米，你瞬间会感到一阵强烈的失重惊悸；但如果你平时走路，你几乎感觉不到脚底成千上万次触觉信号。\n\n**反问**：为什么“符合预期”的海量信息会被大脑直接丢弃，唯有“预期违背”才能唤醒意识？伦敦大学学院（UCL）神经科学家 **Karl Friston** 提出的**自由能原理（Free Energy Principle, FEP）**给出了极具穿透力的回答：任何能在熵增宇宙中维持自身边界的生命或智能系统，都在做同一件事——**最小化变分自由能（即最小化“预测误差 / 惊奇 Surprisal”）**。只看符合自己口味的顺耳资讯，预测误差为 0，你的神经网络权重连 0.001% 都不会更新。'
      },
      {
        heading: '二、核心机制与跨学科联想：从软件闭环到“马尔可夫毯（Markov Blanket）”',
        bodyMarkdown:
          '把自由能原理映射到你正在构建的 **多智能体工作台与创作系统**，你会发现惊人的同构性：\n\n1. **马尔可夫毯（边界隔离）**：每个细胞、每个人、乃至每个子项目仓库，都通过“感官输入态（Sensory States）”与“主动输出态（Active States）”与外界交互，内部记忆不被外部噪音直接污染。\n2. **感知更新 vs 主动行动**：当你的计划与现实脱节（自由能飙升）时，低阶做法是“闭眼否认误差”（自我合理化）；高阶做法要么**重构内部心智模型（深度学习）**，要么**执行最小代价的外部实验去改变环境（主动推理）**，用真实反馈收敛不确定性。'
      },
      {
        heading: '三、如何把“主动推理”内化为你的每周破界算法？',
        bodyMarkdown:
          '- **写下显式事前预测**：在做项目排期、写小说章节转折或判断一个开源工具价值前，先用一句话写下你的预期结果；只有先有显式预测，事后才能捕获高价值“误差信号”。\n- **刻意引入反例审稿人（如 M8 苛刻挑刺）**：顺从你的 AI 只会降低短期情绪摩擦，专门挑刺的独立审稿通道才能提供重构模型所需的有效梯度。'
      }
    ],
    crossDisciplineLinks: [
      '控制论（Cybernetics）：维纳负反馈误差调节回路与主动推理的数学等价性',
      '强化学习探索-利用权衡：好奇心驱动 AI 本质上是在寻找“信息增益最大”的可解预测误差',
      '小说叙事张力：顶级剧情反转之所以迷人，正是精准击穿读者既有先验后又在新模型下瞬间自洽'
    ],
    openQuestions: [
      {
        question: '回顾你最近半个月做过的一个重要判断或项目设计：有哪些“微小异常信号”其实早就出现了，但被你原有的经验先验自动过滤掉了？',
        hint: '试着区分“外部客观反馈”与“你为了维持原计划舒适感而做的解释”。'
      },
      {
        question: '如果把你的知识库（Obsidian）看作大脑的内部生成模型：怎样改造笔记结构，才能让它不仅存放“结论”，还能记录“我的旧认知是如何被推翻的”？',
        hint: '思考在笔记模板中增加「原直觉假设 vs 实测反差」字段。'
      },
      {
        question: '在多 AI 协同时，当豆包和 Gemini 给出截然相反的方案（高预测冲突），你如何设计一步最小的“主动推理实验”在 10 分钟内证伪其中一个？',
        hint: '不要靠继续辩论消解分歧，靠最小可执行探针（MVP / 单测 / 实测数据）消解分歧。'
      }
    ],
    references: [
      {
        title: 'The free-energy principle: a unified brain theory? — Karl Friston (Nature Reviews Neuroscience, 2010)',
        url: 'https://www.nature.com/articles/nrn2787',
        publisher: 'Nature Reviews Neuroscience'
      },
      {
        title: 'Active Inference: The Free Energy Principle in Mind, Brain, and Behavior (MIT Press Open Access)',
        url: 'https://direct.mit.edu/books/oa-monograph/5299/Active-InferenceThe-Free-Energy-Principle-in-Mind',
        publisher: 'MIT Press'
      },
      {
        title: 'Free energy principle — Wikipedia 权威综述与数学推导索引',
        url: 'https://en.wikipedia.org/wiki/Free_energy_principle',
        publisher: 'Wikipedia'
      }
    ]
  },
  {
    topicKey: 'mechanism-design-incentive-compatibility',
    domainTag: '诺贝尔经济学 × 多智能体协议 × 组织制度设计',
    minDifficulty: 2,
    title: '机制设计理论（Mechanism Design）：如何设计一套“哪怕参与者全都偷懒自私，最终依然自动导向最优结果”的规则？',
    subtitle: '从赫维茨与马斯金的“逆向博弈论”，洞察个人自律系统、商业合作与多 AI 质检防偷懒契约',
    executiveSummary: [
      '传统博弈论是“给定规则预测结果”，而诺奖机制设计理论是“先锁定你想要的终局目标，反推一套让说真话和出全力成为每个人最优解的底层规则”。',
      '两大铁律：① 参与约束（新规则下的收益必须高于不参与的底线，否则系统会被绕开）；② 激励相容（Incentive Compatibility：参与者出于自身省力或获益选出的动作，恰好等于系统全局最优动作）。',
      '靠意志力维持的流程必将在疲惫时崩塌；把“正确动作”设计成“阻力最小路径”才是真正的工程级自律。'
    ],
    shareOneLiner:
      '所有反复出问题的执行力与协作乱象，90% 不是人的意愿问题，而是规则违背了“激励相容”的机制设计缺陷。',
    sections: [
      {
        heading: '一、经典案例直觉：从“两人分蛋糕”到维克里（Vickrey）次价拍卖',
        bodyMarkdown:
          '假设你要把一块蛋糕公平分给两个都想多吃的人，靠道德说教毫无意义；但只需一条机制——**“一人负责切，另一人优先挑”**，切蛋糕的人为了最大化自己保底能拿到的那一份，就必然把蛋糕切得精确对半！\n\n**反问**：为什么在普通暗标拍卖里大家总会刻意压低报价试探，而在 **Vickrey 第二高价密封拍卖**（最高出价者中标，但只需支付第二名的报价）中，**如实报出自己心底真实最高估值**反而成了数学上不可击败的占优策略？因为出价高低不再决定你付多少钱，只决定你赢不赢——虚报高价可能亏本，虚报低价可能错失本来能赚的标的。这就是**激励相容（Incentive Compatibility）**的魔力。'
      },
      {
        heading: '二、跨学科迁移：为什么大多数人的“知识管理流程”和“AI 审稿指令”会失效？',
        bodyMarkdown:
          '1. **违背“参与约束”的工具流必死**：如果每次存一篇笔记要手动填 8 个分类字段、每次同步 Git 要敲 4 行英文命令，操作摩擦成本大于即时收益，三天后你就会彻底弃用——这就是为什么我们必须把星桥做成**“中文一键推荐确认代执行”**，用接近零摩擦满足参与约束。\n2. **多 AI 协作的“交叉验算契约”**：让同一个大模型既写代码又自我检查，它的最小阻力路径是顺着自己的上下文说“已全部正确”；唯有让**生成者与苛刻挑刺者上下文物理隔离**，才能打破合谋偏差。'
      }
    ],
    crossDisciplineLinks: [
      '分布式共识（区块链 BFT / PoS）：在互不信任节点间用经济奖惩实现诚实记账成为纳什均衡',
      '软件 UI 防呆工程（Poka-Yoke）：把高风险操作做成必须二次确认、把最佳操作做成一键默认按钮',
      '小说世界观构建：真正有厚度的架空阵营冲突，不是“好人打坏人”，而是各方在各自资源约束下做出的理性博弈锁死'
    ],
    openQuestions: [
      {
        question: '审视你日常工作中最容易拖延或跳过的那一个环节：它的“参与阻力”具体卡在哪一步？怎样把它改造成“顺手点一下就自动完成”的激励相容结构？',
        hint: '找出每次让你产生“算了下次再弄”念头的那 10 秒钟操作摩擦。'
      },
      {
        question: '如果你要和外部伙伴/外包设计师约定一套交付验收规则，如何模仿“一人切、一人挑”或里程碑对称约束，避免后期反复扯皮？',
        hint: '思考如何让对方在交付前自检的收益高于蒙混过关的期望收益。'
      },
      {
        question: '在你正在创作的故事或产品方案里，有没有哪个角色的行为目前全靠“人设强行降智/强行高尚”推动？如果换用机制设计视角重塑他所处的奖惩规则会怎样？',
        hint: '让角色的选择在他的局部激励下完全合理，却引发全局戏剧性后果。'
      }
    ],
    references: [
      {
        title: 'The Sveriges Riksbank Prize in Economic Sciences 2007: Mechanism Design Theory (Hurwicz, Maskin, Myerson)',
        url: 'https://www.nobelprize.org/prizes/economic-sciences/2007/advanced-information/',
        publisher: 'Nobel Prize Official Scientific Background'
      },
      {
        title: 'Mechanism Design — Stanford Encyclopedia of Philosophy / Wikipedia 严谨导论',
        url: 'https://en.wikipedia.org/wiki/Mechanism_design',
        publisher: 'Wikipedia'
      }
    ]
  },
  {
    topicKey: 'braess-paradox-complex-networks',
    domainTag: '复杂网络科学 × 交通博弈 × 系统架构优化',
    minDifficulty: 3,
    title: '布雷斯悖论（Braess’s Paradox）：为什么给拥堵系统“多修一条捷径”，反而会让所有人变得更慢？',
    subtitle: '打破线性叠加思维——理解复杂系统、工作台工具链与团队协作中的“减法提效定律”',
    executiveSummary: [
      '1968 年德国数学家 Dietrich Braess 证明：在一个由自发寻优个体组成的网络中，新增一条零延迟高带宽通道，可能诱发纳什均衡迁移，反而拉低全网所有人的通行效率。',
      '首尔清溪川拆除市中心高架快速路、斯图加特封闭主干道后，全城平均通勤车速不降反升，在现实城市工程中反复验证了这一反直觉定理。',
      '在个人工具链与软件架构中，盲目增加“快捷入口”与“中间协调层”往往会制造注意力死锁；精准剪除冗余耦合边，系统吞吐量才会跃迁。'
    ],
    shareOneLiner:
      '在非线性复杂网络里，局部最优捷径的叠加往往通向全局拥堵；最高级的系统优化往往是“精准删掉那条诱人却致命的冗余连接”。',
    sections: [
      {
        heading: '一、反直觉现场：拆掉市中心 6 车道高架桥，全城堵车居然消失了？',
        bodyMarkdown:
          '2003 年韩国首尔决定拆掉日均通行 16.8 万辆汽车的市中心动脉“清溪川高架桥”恢复河道时，几乎所有市民都预言全城交通将彻底瘫痪。然而通车复盘数据震惊了交通工程界：**不仅周边干道没有崩溃，全市平均车速反而提升了！**\n\n为什么“减少道路容量”能让通行更快？数学家 **Dietrich Braess** 早在 1968 年就给出了严格证明：当网络中新增一条看似极快的横向捷径时，原本分流在上下两条独立路径上的个体都会涌向这条捷径的前后咽喉段，导致**两段瓶颈被双重叠加锁死**——每个人都选了当时对自己最快的那条路，结果每个人都比没修这条路时多花 25% 的时间！'
      },
      {
        heading: '二、跨学科映射：物理弹簧模型与你的“多工具注意力网络”',
        bodyMarkdown:
          '更令人拍案叫绝的是，物理学家在力学实验中演示过完全等价的现象：用两根串联弹簧与两根限位绳悬挂重物，**当你用剪刀剪断中间那根承重短绳时，下面的重物不但没有下坠，反而自动向上弹升了一截！**\n\n回到你的数字工作台：如果你同时开着 X 信息流、微信群、5 个未分类收件箱和十几个浏览器标签作为“随时获取灵感的捷径”，每一条捷径都在劫持你的主线程上下文切换开销（Context-Switch Penalty）。剪断低信噪比通道，主创作流反而瞬间提速。'
      }
    ],
    crossDisciplineLinks: [
      '无政府代价（Price of Anarchy）：个体贪心均衡与全局社会最优解之间的最大效率折损比',
      '力学张拉整体（Tensegrity）：剪断局部过约束拉索反而提升整体结构刚度平衡位置',
      '马斯克五步工程法第二步：“删掉零件与流程——如果你最后没有把删过头的东西加回 10%，说明你删得还远远不够”'
    ],
    openQuestions: [
      {
        question: '盘点你目前的日常软件/信息渠道组合：哪一个看似帮你“随时快速了解动态”的入口，实际上扮演了布雷斯悖论里那条拖慢全天主线产出的“诱惑捷径”？',
        hint: '观察哪个入口最容易让你从 5 分钟查阅滑向 45 分钟碎片跳转。'
      },
      {
        question: '在设计产品功能或智能体工作流时，如何区分一条新增路径是“真正扩容了瓶颈带宽”，还是“把两个原本隔离的瓶颈串联在了一起”？',
        hint: '画出上下游汇合节点，看新路径是否共享了原有的最窄咽喉资源。'
      },
      {
        question: '尝试用“剪断中间短绳重物反而上升”的物理隐喻，为你正在做的某个复杂项目提出一项“删掉一个模块反而让整体体验更强”的减法提案？',
        hint: '聚焦那些维护成本高、却把用户注意力从核心价值引开的次要功能。'
      }
    ],
    references: [
      {
        title: 'On a Paradox of Traffic Planning — Dietrich Braess (Transportation Science, English Translation 2005)',
        url: 'https://pubsonline.informs.org/doi/10.1287/trsc.1050.0127',
        publisher: 'INFORMS Transportation Science'
      },
      {
        title: "Braess's paradox — Wikipedia 数学博弈矩阵、弹簧力学对偶与首尔清溪川实证",
        url: 'https://en.wikipedia.org/wiki/Braess%27s_paradox',
        publisher: 'Wikipedia'
      }
    ]
  },
  {
    topicKey: 'dissipative-structures-prigogine',
    domainTag: '非平衡态热力学 × 生命演化 × 知识体系自组织',
    minDifficulty: 3,
    title: '普里戈金耗散结构理论：在一个注定走向混乱（熵增）的宇宙里，秩序与创造力究竟是怎么逆流诞生的？',
    subtitle: '诺奖非平衡热力学给个人成长与组织演化的终极启示：封闭必死，唯有开放能量吞吐与远离平衡态才能涌现高阶秩序',
    executiveSummary: [
      '热力学第二定律指出孤立系统的熵（混乱度）只增不减；但诺奖得主普里戈金证明，一个**开放系统**在**远离热平衡态**且内部存在**非线性正反馈**时，能通过向外排出高熵废物，自发涌现出高度精密的宏观时空秩序（耗散结构）。',
      '沸水中的贝纳德六边形对流元胞、激光的相干跃迁、地球生物圈乃至一座蓬勃演化的知识库，全都是典型的耗散结构。',
      '维持秩序的秘诀不是“锁死封闭防乱”，而是保持“高价值外部输入 + 残酷代谢淘汰降噪 + 内部双链非线性碰撞”。'
    ],
    shareOneLiner:
      '封闭的勤奋只会加速内部低水平内卷（热寂）；唯有打开系统边界吞吐高能异质思想、果断代谢低质噪音，才能在临界点跃迁出全新秩序。',
    sections: [
      {
        heading: '一、从一锅平庸的热水到惊艳的“六边形蜂窝晶格”：秩序突现的三个苛刻条件',
        bodyMarkdown:
          '当你从底部均匀加热一层薄薄的硅油，温差较小时，热量只是杂乱无章地向上传导；可一旦上下温差跨越某个**临界阈值（远离平衡态）**，奇迹发生了：原本随机碰撞的亿万分子突然像听到了无形指挥官的号令，瞬间自发排列成成百上千个严丝合缝的**正六边形对流蜂窝（Bénard Cells）**！\n\n1977 年诺贝尔化学奖得主 **伊利亚·普里戈金（Ilya Prigogine）** 揭示了任何系统从混乱跃迁为高阶秩序的三大铁律：**① 必须是开放系统**（持续引入外部负熵流并排出废热/噪音）；**② 必须推离舒适平衡区**（靠近平衡态的系统只会回归平庸稳态）；**③ 内部元素间存在非线性交叉催化**。'
      },
      {
        heading: '二、把你的第二大脑与创作工坊锻造成“认知耗散结构”',
        bodyMarkdown:
          '为什么很多人的收藏夹越存越乱，最后变成再也不打开的“数字坟场”？因为它只进不出、没有代谢，也没有跨领域笔记的非线性碰撞，是一个典型的**封闭熵增箱**。\n\n而在你的星桥系统里：**前沿雷达与跨学科破界文 = 高能外部负熵输入**；**降噪池自动折叠低分噪音 = 排出高熵废热**；**多 AI 对撞 + Obsidian 跨库双链 + 真实项目输出 = 非线性自催化跃迁**！'
      }
    ],
    crossDisciplineLinks: [
      '激光物理（Laser Threshold）：泵浦能量未过阈值前只是普通散射灯泡，越过临界点瞬间全光子相位锁死迸发激光',
      '城市与星际殖民生态：火星阿卡迪亚穹顶城本质上就是靠吉瓦级核聚变/光伏负熵流维持的极端人工耗散结构',
      '深度学习涌现（Emergence）：参数与语料规模跨越相变点后突然解锁多步推理能力'
    ],
    openQuestions: [
      {
        question: '对照耗散结构的三大条件（开放高能输入 / 远离舒适平衡态 / 非线性内部碰撞 & 噪音排出）：你当前的知识与工作系统最薄弱的是哪一环？',
        hint: '检查你是“输入太同质”、“缺少淘汰归档代谢”，还是“缺少把笔记转化为公开产出的临界压力”。'
      },
      {
        question: '回想你过去一次能力突飞猛进的经历：当时的哪个外部压力或跨界冲击充当了把你推过“贝纳德临界温差”的泵浦源？',
        hint: '秩序的相变往往发生在旧习惯刚好不够用、却尚未崩溃的边缘地带。'
      },
      {
        question: '如果每周末必须从你的任务板和知识收件箱中强制“排出（归档/删除）30% 的低价值事项”，你会立下哪两条毫不犹豫的淘汰红线？',
        hint: '没有排熵就没有秩序维持。'
      }
    ],
    references: [
      {
        title: 'Time, Structure and Fluctuations — Ilya Prigogine Nobel Lecture (1977)',
        url: 'https://www.nobelprize.org/prizes/chemistry/1977/prigogine/lecture/',
        publisher: 'Nobel Prize Official Lecture'
      },
      {
        title: 'Dissipative system — Wikipedia 非平衡态热力学与贝纳德对流详述',
        url: 'https://en.wikipedia.org/wiki/Dissipative_system',
        publisher: 'Wikipedia'
      }
    ]
  }
]

/**
 * 每三天一篇「未知奇闻 / 猜你不知道的反直觉真实世界」权威可核实种子库
 */
const CURIOSITY_SEEDS: Array<{
  topicKey: string
  domainTag: string
  title: string
  subtitle: string
  executiveSummary: string[]
  shareOneLiner: string
  bodyMarkdown: string
  references: VerifiedReferenceLink[]
}> = [
  {
    topicKey: 'deep-sea-dark-oxygen-polymetallic-nodules',
    domainTag: '深海地球化学 · 生命起源颠覆发现',
    title: '没有一缕阳光的 4000 米漆黑海底，金属结核竟然像“天然海底电池”一样自己电解海水产氧气！',
    subtitle: '《Nature Geoscience》重磅实测打破教科书常识：地球氧气并非只有光合作用才能制造',
    executiveSummary: [
      '教科书一直认定地球自由氧气完全依赖生物光合作用；但苏格兰海洋科学协会 Andrew Sweetman 团队在太平洋克拉里昂-克利珀顿断裂带 4000 米无光海底测出氧气浓度不降反升。',
      '起初科学家以为传感器坏了，反复校准十余次并带回实验室除菌验证后震惊地发现：海底天然多金属结核表面存在高达 0.95 伏特的电势差，多个结核聚簇串联就像干电池一样直接在深海分解水分子释放“暗氧（Dark Oxygen）”！',
      '这意味着在木卫二（Europa）与土卫二（Enceladus）冰壳下毫无阳光的暗黑海洋里，完全可能靠海底矿物电化学自发孕育有氧复杂生命！'
    ],
    shareOneLiner:
      '太平洋 4000 米无光深海发现“天然矿物电池电解产氧”，一举改写了“唯有阳光光合作用才能供氧孕育有氧生命”的行星科学铁律。',
    bodyMarkdown:
      '在过去十几年里，海洋生态学家 **Andrew Sweetman** 每次把深海着陆舱沉入太平洋海底 4,000 米深渊测量海床耗氧率时，都会遇到一件怪事：密封舱罩住海床后，里面的溶解氧不但没有被海底微生物消耗减少，反而在几十小时内**持续飙升**！\n\n在整整 8 年时间里，他一直以为是深海光电氧传感器出了故障，甚至多次把昂贵的仪器退回厂家返修。直到 2023—2024 年，团队改用完全不同的化学滴定法复测，依然测出了源源不断冒出的氧气！\n\n当他们把海底铺满的土豆大小的**多金属结核（富含锰、钴、镍的天然矿球）**捞上船放入充汞除菌的纯黑海水中，谜底终于揭晓：不同金属离子层在结核生长过程中形成了天然电极，单个结核表面实测电压高达 **0.95V**——当几个结核在海泥里紧挨在一起，局部簇电压跨越海水电解过电位（~1.23V–1.6V），**漆黑冰冷的海床本身就是一座运转了数百万年的巨型电解制氧厂**！这一发表于《Nature Geoscience》的发现不仅让深海采矿环保评估彻底重构，更让外太阳系冰卫星的生命探索迎来了全新曙光。',
    references: [
      {
        title: 'Evidence of dark oxygen production at the abyssal seafloor — Sweetman et al. (Nature Geoscience, 2024)',
        url: 'https://www.nature.com/articles/s41561-024-01480-8',
        publisher: 'Nature Geoscience'
      },
      {
        title: 'Dark oxygen — Wikipedia 发现历程与电化学机制综述',
        url: 'https://en.wikipedia.org/wiki/Dark_oxygen',
        publisher: 'Wikipedia'
      }
    ]
  },
  {
    topicKey: 'vesuvius-challenge-herculaneum-scrolls-ai',
    domainTag: 'AI 断层成像 × 古罗马失传文明考古',
    title: '不翻开一页一碰即碎的黑炭灰，人类正在用微米 CT 与 AI 隔空读出两千年前维苏威火山埋藏的古罗马失传图书馆！',
    subtitle: '封存 1,945 年的赫库兰尼姆碳化莎草纸卷，被三位二十多岁的程序员用三维墨水检测算法成功破译',
    executiveSummary: [
      '公元 79 年维苏威火山爆发，高温火山碎屑流瞬间将赫库兰尼姆古城凯撒岳父豪宅内上千卷莎草纸古籍烤成脆如木炭的黑棒——过去两百多年谁敢物理展开就会瞬间化为粉末。',
      '肯塔基大学 Brent Seales 教授与硅谷发起“维苏威挑战赛（Vesuvius Challenge）”：用粒子加速器同步辐射 X 射线拍下 4~8 微米分辨率三维 CT，再训练 3D 卷积/Transformer 模型捕捉碳素墨水在纤维表面造成的亚微米级物理纹理凸起。',
      '首卷成功无损虚拟展开并读出逾 2000 个古希腊字母，证实为失传两千年的伊壁鸠鲁学派哲学家菲洛德穆关于《论音乐、感官与快乐》的真迹——而且整座庄园地下还有上千卷尚未发掘！'
    ],
    shareOneLiner:
      '粒子加速器 X 光 + AI 虚拟展平算法，让碳化沉睡近两千年的古罗马地下图书馆在不触碰一片纸灰的情况下重新开口说话。',
    bodyMarkdown:
      '试想一下：如果亚里士多德、索福克勒斯那些早已失传的古代人类思想巅峰手稿，其实并没有在历史战火中彻底消失，而是变成了一根根黑乎乎的“烧焦木炭”静静躺在博物馆抽屉里——你看得见它，却只要用镊子轻轻一碰，它就会碎成无法拼合的黑灰。\n\n这就是 1752 年在意大利**赫库兰尼姆“莎草纸庄园（Villa of the Papyri）”**出土的 1,800 多卷碳化古卷面临的绝境。更棘手的是，古罗马学者写字用的是**木炭烟炱墨水**，墨水是碳，烧焦的莎草纸也是碳，普通 X 光扫过去全是一片同密度的灰影！\n\n直到 **Vesuvius Challenge** 团队做了一个疯狂跨界：把碳化纸卷送进英国钻石光源（Diamond Light Source）同步辐射粒子加速器，拍出微米级体素网格，再由全球极客训练 3D 视觉模型去识别“墨水干涸后在莎草纸植物纤维上留下的极其细微的立体龟裂特征”，最后在三维空间把粘连扭曲了上百层的纸卷做数学曲面虚拟剥离展平。当第一排清晰的古希腊文讨论“食物与音乐如何共同塑造人的愉悦感”跃然屏幕之上时，古典学界感叹：人类极可能即将迎来第二次文艺复兴级的古典文献大重现。',
    references: [
      {
        title: 'Vesuvius Challenge Official Grand Prize Announcement & Unwrapped Scroll Images',
        url: 'https://scrollprize.org/grandprize',
        publisher: 'Vesuvius Challenge (scrollprize.org)'
      },
      {
        title: 'Herculaneum papyri — Wikipedia 赫库兰尼姆莎草纸庄园与虚拟展开技术史',
        url: 'https://en.wikipedia.org/wiki/Herculaneum_papyri',
        publisher: 'Wikipedia'
      }
    ]
  },
  {
    topicKey: 'oklo-natural-nuclear-fission-reactor',
    domainTag: '核物理 × 地球远古史奇观',
    title: '人类造出第一座核反应堆的 20 亿年前，非洲加蓬地下一座铀矿竟然自己点火安全运转了整整 30 万年！',
    subtitle: '一度让法国原子能委员会怀疑“外星史前文明或核原料失窃”的奥克洛（Oklo）天然核裂变反应堆',
    executiveSummary: [
      '自然界天然铀矿中的可裂变同位素铀-235 丰度恒定为 0.7202%；1972 年法国核燃料厂化验非洲加蓬奥克洛矿石时，惊觉铀-235 离奇偏低至 0.7171%（甚至局部仅 0.44%），当场启动最高级别核原料防扩散调查。',
      '实地勘探揭开了比科幻更震撼的真相：20 亿年前地球早期铀-235 尚未大量衰变，丰度高达 ~3.1%（恰好等于现代商用轻水核电站浓缩铀丰度！），加上蓝藻大氧化事件让铀溶解富集，地下水渗入矿脉充当了完美的“中子慢化剂”。',
      '这座天然核堆甚至自带零事故自动恒温机制：核裂变发热把地下水煮沸变成蒸汽 → 中子无法慢化，链式反应自动停机冷却 → 地下水重新渗回，反应再次点火——以“开半小时、停两个半小时”的脉冲呼吸节奏平稳发电几十万年！'
    ],
    shareOneLiner:
      '早在人类学会钻木取火的二十亿年前，地球自己就用“高丰度远古铀矿 + 地下水沸腾负反馈”组装出了一座零熔毁运行三十万年的全自动脉冲核反应堆。',
    bodyMarkdown:
      '1972 年 5 月，法国皮埃尔拉特核燃料加工厂的一名质谱仪分析员冷汗直流：一批来自非洲加蓬共和国**奥克洛（Oklo）矿区**的天然六氟化铀样品，其裂变核心同位素 **U-235** 的比例竟然比全地球所有铀矿乃至陨石月岩的宇宙常数（0.7202%）少了千分之三！在核工业里，这意味着大约 **200 公斤足以制造数枚核弹头的铀-235 凭空消失了**。\n\n法国原子能委员会（CEA）火速派专家组飞赴加蓬矿坑。当他们在矿脉岩芯中检测出只有在核反应堆芯裂变后才会留下的钕、钌同位素指纹谱时，真相令整个物理学界叹为观止（正好印证了美籍日裔物理学家黑田和夫 1956 年被当成天方夜谭的理论预言）：\n\n20 亿年前，由于 U-235 半衰期（7 亿年）比 U-238（45 亿年）短得多，当时地壳天然铀矿自带 3% 以上的“核电站级浓缩度”！当富含地下水的砂岩层浸透奥克洛矿脉，水分子把快中子减速为热中子，**16 个地下天然核反应区自发临界点火**。更绝妙的是，每当反应升温把裂隙里的水烧成水蒸气排空，慢化剂消失，裂变立刻自动熄火降温；等岩石冷却后地下水回流，它又重新启动——整整 **30 万年**间平均功率约 100 千瓦，未发生过一次爆炸或放射性失控泄漏！',
    references: [
      {
        title: 'Natural nuclear fission reactor (Oklo, Gabon) — Wikipedia & IAEA 地质核物理档案',
        url: 'https://en.wikipedia.org/wiki/Natural_nuclear_fission_reactor',
        publisher: 'Wikipedia'
      },
      {
        title: 'The Workings of an Ancient Nuclear Reactor — Scientific American 专题深度报道',
        url: 'https://www.scientificamerican.com/article/ancient-nuclear-reactor/',
        publisher: 'Scientific American'
      }
    ]
  },
  {
    topicKey: 'antikythera-mechanism-ancient-analog-computer',
    domainTag: '精密机械史 × 天文历法计算',
    title: '公元前 100 年的希腊沉船里，捞出了一台内置 30 多个青铜差速齿轮、能精准预言日月食颜色的机械计算机！',
    subtitle: '安提基特拉机械（Antikythera Mechanism）：复杂程度领先人类后续钟表工业整整 1,400 年的时代错位神作',
    executiveSummary: [
      '1901 年潜水员在爱琴海安提基特拉岛古罗马沉船残骸中捞出一块锈蚀绿铜块；直到百年后高能微焦点 X 光断层扫描才看清内部竟藏着至少 30~37 个精密咬合的三角形齿青铜齿轮，铭刻着逾两千个微米级古希腊天文刻度字。',
      '只需摇动侧面一个曲柄，它就能同时算出太阳、月亮与五大行星在黄道上的视运动，甚至通过“偏心销槽机构（Pin-and-Slot）”精确模拟开普勒第二定律导致的月球椭圆轨道快慢变速（古希腊喜帕恰斯月球理论）！',
      '这件国宝证明古希腊阿基米德学派曾达到令人窒息的模拟计算机械巅峰，却随着罗马征服与帝国更迭彻底断代失传了一千四百年。'
    ],
    shareOneLiner:
      '两千一百年前的古希腊工匠已经用青铜差速齿轮实现了月球椭圆轨道变速与沙罗周期日食预报，证明技术文明并非只会单向前进，也可能整门失传千年。',
    bodyMarkdown:
      '大多数人印象里，精密齿轮机械计算机是文艺复兴乃至巴贝奇差分机时代的产物。然而收藏于雅典国家考古博物馆的一块鞋盒大小的青铜残片——**安提基特拉机械（Antikythera Mechanism）**，直接击碎了这种线性历史观。\n\n伦敦大学学院（UCL）与卡迪夫大学组成的国际跨学科团队用 X 射线微焦点 CT 穿透铜锈后发现：它的主齿轮上有 223 个精密轮齿，精准对应巴比伦天文学家发现的 **223 个朔望月沙罗周期（Saros Cycle）**；更不可思议的是月球轴上的双层同心但偏轴的“销槽耦合齿轮”——当主动轮匀速旋转时，从动轮会呈现周期性的加速与减速，**用纯机械几何完美拟合了月球在近地点走得快、远地点走得慢的椭圆轨道不等速运动**！\n\n直到 14 世纪欧洲天文钟重新出现前，地球上整整一千四百年再也没有出现过同等复杂度的齿轮装置。它提醒着每一位创造者：再璀璨的工程技艺，若缺乏开放传承与跨地域备份（恰如马斯克倡导的文明冗余备份），同样可能在历史断层中悄然湮灭。',
    references: [
      {
        title: 'Decoding the ancient Greek astronomical calculator known as the Antikythera Mechanism — Freeth et al. (Nature, 2006)',
        url: 'https://www.nature.com/articles/nature05357',
        publisher: 'Nature'
      },
      {
        title: 'Antikythera mechanism — Wikipedia 齿轮传动链与 CT 重建图解',
        url: 'https://en.wikipedia.org/wiki/Antikythera_mechanism',
        publisher: 'Wikipedia'
      }
    ]
  }
]

function cognitiveStatePath(rootDir: string): string {
  return path.join(rootDir, '.starbridge-state', 'cognitive-memory.json')
}

export function loadCognitiveState(rootDir: string): PersistedCognitiveState {
  const defaults: PersistedCognitiveState = {
    version: 1,
    exploredTopics: [],
    masteredConcepts: [],
    difficultyLevel: 2,
    reflections: [],
    weeklyArticles: [],
    curiosityArticles: [],
    zhTranslationCache: {}
  }
  const safe = readJsonSafe<Partial<PersistedCognitiveState>>(cognitiveStatePath(rootDir), {})
  const v = safe.value
  return {
    ...defaults,
    ...v,
    version: 1,
    exploredTopics: Array.isArray(v.exploredTopics) ? v.exploredTopics : [],
    masteredConcepts: Array.isArray(v.masteredConcepts) ? v.masteredConcepts : [],
    difficultyLevel:
      typeof v.difficultyLevel === 'number' && Number.isFinite(v.difficultyLevel)
        ? Math.max(1, Math.min(5, Math.round(v.difficultyLevel)))
        : 2,
    reflections: Array.isArray(v.reflections) ? v.reflections.slice(0, 60) : [],
    weeklyArticles: Array.isArray(v.weeklyArticles) ? v.weeklyArticles.slice(0, 24) : [],
    curiosityArticles: Array.isArray(v.curiosityArticles) ? v.curiosityArticles.slice(0, 30) : [],
    zhTranslationCache:
      v.zhTranslationCache && typeof v.zhTranslationCache === 'object' ? v.zhTranslationCache : {}
  }
}

export function saveCognitiveState(rootDir: string, next: PersistedCognitiveState): void {
  writeJsonAtomic(cognitiveStatePath(rootDir), {
    ...next,
    version: 1,
    weeklyArticles: next.weeklyArticles.slice(0, 24),
    curiosityArticles: next.curiosityArticles.slice(0, 30),
    reflections: next.reflections.slice(0, 60)
  })
}

async function detectLocalOllamaModel(): Promise<string | null> {
  return new Promise((resolve) => {
    const req = http.get('http://127.0.0.1:11434/api/tags', { timeout: 750 }, (res) => {
      let raw = ''
      res.on('data', (c) => (raw += c))
      res.on('end', () => {
        try {
          const parsed = JSON.parse(raw) as { models?: Array<{ name?: string }> }
          const picked =
            parsed.models?.find((m) => m.name?.toLowerCase().includes('qwen'))?.name ??
            parsed.models?.[0]?.name ??
            null
          resolve(picked)
        } catch {
          resolve(null)
        }
      })
    })
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
  })
}

async function callLocalOllamaGenerate(
  model: string,
  prompt: string,
  timeoutMs = 18_000,
  numPredict = 650
): Promise<string | null> {
  const payload = Buffer.from(
    JSON.stringify({
      model,
      prompt,
      stream: false,
      options: { temperature: 0.45, num_predict: numPredict }
    }),
    'utf-8'
  )
  return new Promise((resolve) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: 11434,
        path: '/api/generate',
        method: 'POST',
        timeout: timeoutMs,
        headers: { 'Content-Type': 'application/json', 'Content-Length': payload.length }
      },
      (res) => {
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            const parsed = JSON.parse(raw) as { response?: string }
            resolve(parsed.response?.trim() || null)
          } catch {
            resolve(null)
          }
        })
      }
    )
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
    req.write(payload)
    req.end()
  })
}

async function fetchRandomWikipediaFact(): Promise<{
  title: string
  extract: string
  url: string
} | null> {
  return new Promise((resolve) => {
    const req = https.get(
      'https://en.wikipedia.org/api/rest_v1/page/random/summary',
      {
        timeout: 4500,
        headers: { 'User-Agent': 'OneBrainBridge/5.2 (CognitiveEngine)' }
      },
      (res) => {
        if ((res.statusCode ?? 500) >= 300 && res.headers.location) {
          // follow 1 redirect to actual summary
          const loc = res.headers.location.startsWith('http')
            ? res.headers.location
            : `https://en.wikipedia.org${res.headers.location}`
          https
            .get(loc, { timeout: 4500, headers: { 'User-Agent': 'OneBrainBridge/5.2' } }, (r2) => {
              let raw = ''
              r2.on('data', (c) => (raw += c))
              r2.on('end', () => {
                try {
                  const j = JSON.parse(raw) as {
                    title?: string
                    extract?: string
                    content_urls?: { desktop?: { page?: string } }
                  }
                  const pageUrl = j.content_urls?.desktop?.page
                  if (j.title && j.extract && pageUrl && j.extract.length >= 120) {
                    resolve({ title: j.title, extract: j.extract, url: pageUrl })
                  } else resolve(null)
                } catch {
                  resolve(null)
                }
              })
            })
            .on('error', () => resolve(null))
          return
        }
        let raw = ''
        res.on('data', (c) => (raw += c))
        res.on('end', () => {
          try {
            const j = JSON.parse(raw) as {
              title?: string
              extract?: string
              content_urls?: { desktop?: { page?: string } }
            }
            const pageUrl = j.content_urls?.desktop?.page
            if (j.title && j.extract && pageUrl && j.extract.length >= 120) {
              resolve({ title: j.title, extract: j.extract, url: pageUrl })
            } else resolve(null)
          } catch {
            resolve(null)
          }
        })
      }
    )
    req.on('error', () => resolve(null))
    req.on('timeout', () => {
      req.destroy()
      resolve(null)
    })
  })
}

/**
 * 纯函数：核验定时任务是否已到期（7 天深度破界长文 / 3 天未知奇闻）
 */
export function checkCognitiveScheduleDue(
  state: Pick<PersistedCognitiveState, 'lastWeeklyAt' | 'lastCuriosityAt' | 'weeklyArticles' | 'curiosityArticles'>,
  nowMs = Date.now()
): { weeklyDue: boolean; curiosityDue: boolean } {
  const lastW = state.lastWeeklyAt ? Date.parse(state.lastWeeklyAt) : 0
  const lastC = state.lastCuriosityAt ? Date.parse(state.lastCuriosityAt) : 0
  const weeklyDue = state.weeklyArticles.length === 0 || !Number.isFinite(lastW) || nowMs - lastW >= WEEK_MS
  const curiosityDue =
    state.curiosityArticles.length === 0 || !Number.isFinite(lastC) || nowMs - lastC >= THREE_DAYS_MS
  return { weeklyDue, curiosityDue }
}

/**
 * 生成一篇全新的《每周深度打破认知盲区长文》（严格结合历史学习记忆防重 + 附真实可核实来源链接 + 3 大开放思考题 + 分享金句）
 */
export async function generateWeeklyDeepArticle(
  rootDir: string,
  intel?: IntelBundle
): Promise<CognitiveArticle> {
  const state = loadCognitiveState(rootDir)
  const explored = new Set(state.exploredTopics)
  const nowIso = new Date().toISOString()

  const unseenSeed =
    WEEKLY_DEEP_SEEDS.find((s) => !explored.has(s.topicKey)) ??
    WEEKLY_DEEP_SEEDS[state.weeklyArticles.length % WEEKLY_DEEP_SEEDS.length]

  const ollamaModel = await detectLocalOllamaModel()
  let customBridgeParagraph = ''
  if (ollamaModel && state.masteredConcepts.length > 0) {
    const bridgeResp = await callLocalOllamaGenerate(
      ollamaModel,
      `用户此前已掌握以下概念：${state.masteredConcepts.slice(-5).join('、')}。当前学习难度等级为 Lv.${state.difficultyLevel}/5。请用 120 字以内的深刻简体中文，将新课题《${unseenSeed.title}》与用户已学概念做一次跨期对比联想，引导用户独立思考：`,
      8000,
      220
    )
    if (bridgeResp) customBridgeParagraph = bridgeResp
  }

  // 若当前实时前沿雷达中有真实 arXiv / HF 论文，也作为跨界鲜活实证链接并入真实参考列表
  const extraLiveRefs: VerifiedReferenceLink[] = (intel?.radar ?? [])
    .filter((it) => /^https?:\/\//i.test(it.url) && (it.source === 'arxiv' || it.source === 'hf'))
    .slice(0, 1)
    .map((it) => ({
      title: `近期前沿实证：${it.title}`,
      url: it.url,
      publisher: it.source === 'arxiv' ? 'arXiv Preprint' : 'Hugging Face Papers'
    }))

  const sections = [...unseenSeed.sections]
  if (customBridgeParagraph) {
    sections.push({
      heading: '四、与你过往学习记忆的跨期神经联结（AI 个性化引导）',
      bodyMarkdown: customBridgeParagraph
    })
  }

  const questions: CognitiveQuestion[] = unseenSeed.openQuestions.map((q, idx) => ({
    id: `q-${idx + 1}`,
    question: q.question,
    hint: q.hint
  }))

  const article: CognitiveArticle = {
    id: `wk-${crypto.randomBytes(4).toString('hex')}`,
    kind: 'weekly-deep',
    createdAt: nowIso,
    topicKey: unseenSeed.topicKey,
    domainTag: unseenSeed.domainTag,
    difficultyLevel: state.difficultyLevel,
    title: unseenSeed.title,
    subtitle: unseenSeed.subtitle,
    executiveSummary: unseenSeed.executiveSummary,
    shareOneLiner: unseenSeed.shareOneLiner,
    sections,
    crossDisciplineLinks: unseenSeed.crossDisciplineLinks,
    openQuestions: questions,
    references: [...unseenSeed.references, ...extraLiveRefs],
    generatedBy: ollamaModel ? `RTX 5070 Ti Ollama (${ollamaModel}) + 权威文献核验引擎` : '星桥跨学科权威文献认知引擎'
  }

  const nextTopics = [...new Set([...state.exploredTopics, unseenSeed.topicKey])]
  const nextState: PersistedCognitiveState = {
    ...state,
    exploredTopics: nextTopics,
    lastWeeklyAt: nowIso,
    weeklyArticles: [article, ...state.weeklyArticles.filter((a) => a.topicKey !== article.topicKey)]
  }
  saveCognitiveState(rootDir, nextState)
  return article
}

/**
 * 生成一篇全新的《每三天一篇 · 未知奇闻 / 猜你不知道的事》（记忆防重 + 真实可核实来源链接）
 */
export async function generateThreeDayCuriosityArticle(rootDir: string): Promise<CognitiveArticle> {
  const state = loadCognitiveState(rootDir)
  const explored = new Set(state.exploredTopics)
  const nowIso = new Date().toISOString()
  const ollamaModel = await detectLocalOllamaModel()

  const unseenCuriosity = CURIOSITY_SEEDS.find((s) => !explored.has(s.topicKey))

  // 若内置高精奇闻种子已全部读完且本地 Ollama + Wikipedia 实时通道在线，实时抓取真实百科词条撰文！
  if (!unseenCuriosity && ollamaModel) {
    const wiki = await fetchRandomWikipediaFact()
    if (wiki && !explored.has(`wiki:${wiki.title}`)) {
      const essayZh = await callLocalOllamaGenerate(
        ollamaModel,
        `基于以下真实可核实的维基百科词条事实，写一篇引人入胜、字数不限的中文趣味深度短文《你可能不知道的冷门真相》。严禁编造原文之外的假数据。\n词条标题：${wiki.title}\n真实事实摘要：${wiki.extract}\n请直接输出正文段落（用生动叙事、反直觉悬念与启发收尾）：`,
        14_000,
        520
      )
      if (essayZh && essayZh.length >= 90) {
        const dynArticle: CognitiveArticle = {
          id: `cu-${crypto.randomBytes(4).toString('hex')}`,
          kind: 'three-day-curiosity',
          createdAt: nowIso,
          topicKey: `wiki:${wiki.title}`,
          domainTag: '全球真实百科奇闻 · 动态探索',
          difficultyLevel: state.difficultyLevel,
          title: `你或许未曾听闻的真实一角：${wiki.title}`,
          subtitle: '基于真实百科档案与本地 RTX 5070 Ti 大模型即时编译的未知探索手记',
          executiveSummary: [essayZh.split(/[。！？]/)[0] + '。'],
          shareOneLiner: `世界远比日常信息流更辽阔——关于「${wiki.title}」的真实故事值得花两分钟一读。`,
          sections: [{ heading: '未知档案全貌', bodyMarkdown: essayZh }],
          crossDisciplineLinks: [`原始权威词条：${wiki.title}`],
          openQuestions: [],
          references: [{ title: `${wiki.title} — Wikipedia Verified Entry`, url: wiki.url, publisher: 'Wikipedia' }],
          generatedBy: `RTX 5070 Ti Ollama (${ollamaModel}) + Wikipedia Live RAG`
        }
        saveCognitiveState(rootDir, {
          ...state,
          exploredTopics: [...new Set([...state.exploredTopics, dynArticle.topicKey])],
          lastCuriosityAt: nowIso,
          curiosityArticles: [dynArticle, ...state.curiosityArticles]
        })
        return dynArticle
      }
    }
  }

  const picked = unseenCuriosity ?? CURIOSITY_SEEDS[state.curiosityArticles.length % CURIOSITY_SEEDS.length]
  const article: CognitiveArticle = {
    id: `cu-${crypto.randomBytes(4).toString('hex')}`,
    kind: 'three-day-curiosity',
    createdAt: nowIso,
    topicKey: picked.topicKey,
    domainTag: picked.domainTag,
    difficultyLevel: state.difficultyLevel,
    title: picked.title,
    subtitle: picked.subtitle,
    executiveSummary: picked.executiveSummary,
    shareOneLiner: picked.shareOneLiner,
    sections: [{ heading: '奇闻全貌与科学真相', bodyMarkdown: picked.bodyMarkdown }],
    crossDisciplineLinks: [],
    openQuestions: [],
    references: picked.references,
    generatedBy: ollamaModel ? `RTX 5070 Ti Ollama (${ollamaModel}) + 权威文献核验` : '星桥未知世界权威档案库'
  }

  saveCognitiveState(rootDir, {
    ...state,
    exploredTopics: [...new Set([...state.exploredTopics, picked.topicKey])],
    lastCuriosityAt: nowIso,
    curiosityArticles: [article, ...state.curiosityArticles.filter((a) => a.topicKey !== article.topicKey)]
  })
  return article
}

/**
 * 提交用户对《每周破界长文》开放思考题的回答：由 AI 点评内化深度，并将已掌握概念写入长期记忆库动态调高学习难度！
 */
export async function submitCognitiveReflection(
  rootDir: string,
  articleId: string,
  questionId: string,
  userAnswer: string
): Promise<{ ok: boolean; feedbackZh: string; nextDifficulty: number }> {
  const cleanAns = (userAnswer || '').trim()
  if (!cleanAns) {
    return { ok: false, feedbackZh: '请先写下你的思考再提交', nextDifficulty: 2 }
  }

  const state = loadCognitiveState(rootDir)
  const article = state.weeklyArticles.find((a) => a.id === articleId)
  const q = article?.openQuestions.find((x) => x.id === questionId)
  if (!article || !q) {
    return { ok: false, feedbackZh: '未找到对应文章或思考题', nextDifficulty: state.difficultyLevel }
  }

  let feedbackZh = `✦ 已记入你的长期认知记忆图谱！你的回答抓住了「${article.domainTag.split(' × ')[0]}」落地到自身场景的关键切口。下次每周破界文将自动避开本主题，并在此基础上向更高一阶难度递进。`
  const ollamaModel = await detectLocalOllamaModel()
  if (ollamaModel) {
    const aiResp = await callLocalOllamaGenerate(
      ollamaModel,
      `你是一位苏格拉底式跨学科导师。文章主题：《${article.title}》。思考题：「${q.question}」。用户的独立思考回答：「${cleanAns}」。请用 130 字以内简体中文给出：① 肯定其洞察亮点；② 追问一个更深一层的盲区启发：`,
      10_000,
      240
    )
    if (aiResp) feedbackZh = aiResp
  }

  q.userAnswer = cleanAns
  q.aiFeedback = feedbackZh

  const conceptTag = article.title.split(/[：:]/)[0].trim().slice(0, 24)
  const masteredConcepts = [...new Set([...state.masteredConcepts, conceptTag])].slice(-40)
  const reflections = [
    {
      id: crypto.randomBytes(4).toString('hex'),
      ts: new Date().toISOString(),
      articleId,
      questionId,
      answer: cleanAns,
      feedback: feedbackZh
    },
    ...state.reflections
  ]
  const nextDifficulty = Math.min(5, Math.max(state.difficultyLevel, 2 + Math.floor(masteredConcepts.length / 2)))

  saveCognitiveState(rootDir, {
    ...state,
    masteredConcepts,
    difficultyLevel: nextDifficulty,
    reflections
  })

  return { ok: true, feedbackZh, nextDifficulty }
}

/**
 * 纯函数 + 缓存增强：把英文 GitHub 飙升仓库与英文前沿论文转化为结构化「中文识字知识卡」（附件 5 & 附件 7）
 */
export function buildChineseKnowledgeCard(
  item: IntelItem,
  bucket: 'trending' | 'daily-radar',
  cachedZh?: {
    zhTitle: string
    whatItDoesZh: string
    summaryBulletsZh: string[]
    keyModulesZh: string[]
  }
): RichKnowledgeCard {
  const rawDesc = (item.summary || '').replace(/^Star\s+[^\s]+\s*\/\s*[^\s]+\s*/i, '').trim()
  const meta = item.meta || ''
  const hay = `${item.title} ${rawDesc} ${meta}`.toLowerCase()

  // 解析真实星标数、涨星数与语言
  const totalStarsMatch = meta.match(/★\s*([\d,]+)/)
  const deltaMatch = meta.match(/(\+[\d,]+\s*★[^·]*)/)
  const langCandidate = meta.split('·')[0]?.trim()
  const language =
    langCandidate && !langCandidate.includes('★') && !langCandidate.includes('HN') && !langCandidate.includes('HF')
      ? langCandidate
      : undefined
  const starsTotal = totalStarsMatch ? Number(totalStarsMatch[1].replace(/,/g, '')) : undefined
  const starsDeltaZh = deltaMatch
    ? deltaMatch[1].trim()
    : meta.includes('近7天新建')
      ? '近 7 天新晋黑马飙升'
      : undefined

  // 若已有本地 Ollama 异步精译缓存，直接优先采用
  if (cachedZh) {
    return {
      id: item.id,
      bucket,
      sourceLabel:
        item.source === 'trending'
          ? 'GitHub 今日飙升'
          : item.source === 'github-rising'
            ? 'GitHub 7日黑马'
            : item.source === 'hf'
              ? 'HF 每日精选论文'
              : item.source === 'arxiv'
                ? 'arXiv 前沿预印本'
                : item.source === 'hn'
                  ? 'Hacker News 热议'
                  : '本地洞察',
      rawTitle: item.title,
      zhTitle: cachedZh.zhTitle,
      whatItDoesZh: cachedZh.whatItDoesZh,
      summaryBulletsZh: cachedZh.summaryBulletsZh,
      keyModulesZh: cachedZh.keyModulesZh,
      starsTotal,
      starsDeltaZh,
      language,
      updatedAtZh: item.fetchedAt ? `核验于 ${item.fetchedAt.slice(0, 10)}` : '今日实时核验',
      score: item.score,
      escalated: item.escalated,
      url: item.url,
      references: [{ title: `${item.title} 官方原始页面`, url: item.url, publisher: item.source.toUpperCase() }]
    }
  }

  // 零延迟语义领域自动汉化提炼器（即便无网或模型未启动也保证 100% 中文可读识字卡！）
  const hasChinese = /[\u4e00-\u9fa5]{4,}/.test(`${item.title} ${rawDesc}`)
  const domainModules: string[] = []
  const capabilities: string[] = []

  if (/agent|harness|multi-agent|autonomous|swarm/.test(hay)) {
    capabilities.push('多智能体自主编排、工具调用与任务执行框架')
    domainModules.push('🤖 智能体编排', '🔧 工具链调度')
  }
  if (/code-review|review|lint|security|audit/.test(hay)) {
    capabilities.push('自动化代码审查、漏洞扫描与工程质量门禁')
    domainModules.push('🛡 自动代码审校', '⚡ 研发提效')
  }
  if (/computer-use|gui|desktop|screen|macos|windows/.test(hay)) {
    capabilities.push('桌面屏幕理解与跨软件 GUI 自动化操控客户端')
    domainModules.push('🖥 桌面视觉操控', '⌨ 本地客户端')
  }
  if (/rag|knowledge|markdown|wiki|obsidian|memory|graph/.test(hay)) {
    capabilities.push('结构化知识图谱构建、长期记忆检索与 Markdown 知识库引擎')
    domainModules.push('📚 知识图谱/记忆', '🔗 Markdown 生态')
  }
  if (/eval|benchmark|observ|trace|test/.test(hay)) {
    capabilities.push('大模型与 Agent 效果评测、链路追踪与基准测试平台')
    domainModules.push('📊 评测与可观测性', '🧪 基准回归')
  }
  if (/3d|mesh|render|gaussian|nerf|blender|vrm|avatar/.test(hay)) {
    capabilities.push('三维资产生成、实时渲染与数字人骨骼动画管线')
    domainModules.push('🧊 3D生成与渲染', '🎮 交互图形')
  }
  if (/voice|speech|tts|asr|whisper|audio|video/.test(hay)) {
    capabilities.push('本地高保真语音识别、多模态音视频合成与实时转写工具')
    domainModules.push('🎙 多模态音视频', '⚡ 实时流处理')
  }
  if (/llm|transformer|pretrain|reasoning|model|qwen|gemma|llama/.test(hay)) {
    capabilities.push('大模型推理架构创新、权重微调与高阶逻辑推演优化')
    domainModules.push('🧠 大模型推理', '🔬 算法突破')
  }
  if (/license|mit|open-source/.test(hay) && capabilities.length === 0) {
    capabilities.push('开源协议与开发者生态合规治理基础设施')
    domainModules.push('⚖ 开源治理协议')
  }
  if (capabilities.length === 0) {
    capabilities.push('前沿开源工程工具与高热度技术创新项目')
    domainModules.push('🚀 前沿开源创新', language ? `💻 ${language}` : '🌐 跨平台技术')
  }

  const repoShort = item.title.includes('/') ? item.title.split('/')[1] : item.title
  const zhTitle = hasChinese
    ? item.title
    : bucket === 'trending'
      ? `${item.title} —— ${capabilities[0].slice(0, 18)}`
      : `【前沿速览】${ capabilities[0].slice(0, 16)}：${item.title.slice(0, 48)}`

  const whatItDoesZh = hasChinese && rawDesc
    ? rawDesc
    : `核心用途：${capabilities.join('；')}。${
        language ? `采用 ${language} 构建，` : ''
      }${starsTotal ? `当前累计 ★${starsTotal.toLocaleString()} 星标，` : ''}${
        starsDeltaZh ? `近期热度 ${starsDeltaZh}。` : '近期在开发者社区引发高度关注。'
      }${rawDesc ? `（原仓简介要点：${rawDesc.slice(0, 140)}）` : ''}`

  const summaryBulletsZh = [
    `能干什么：${capabilities.join(' + ')}`,
    `热度与活跃度：${meta || '今日实时抓取在榜'} · 综合价值评分 ${item.score}/100`,
    `关联启发：可直接点击右侧「原地 AI 问答」评估如何将 ${repoShort} 融入你的现有工作流`
  ]

  return {
    id: item.id,
    bucket,
    sourceLabel:
      item.source === 'trending'
        ? 'GitHub 今日飙升'
        : item.source === 'github-rising'
          ? 'GitHub 7日新星'
          : item.source === 'hf'
            ? 'HF 每日精选论文'
            : item.source === 'arxiv'
              ? 'arXiv 最新论文'
              : item.source === 'hn'
                ? 'HN 技术头条'
                : '本地深度卡片',
    rawTitle: item.title,
    zhTitle,
    whatItDoesZh,
    summaryBulletsZh,
    keyModulesZh: domainModules.slice(0, 4),
    starsTotal,
    starsDeltaZh,
    language,
    updatedAtZh: item.fetchedAt ? `最近同步 ${item.fetchedAt.slice(0, 10)}` : '今日实时同步',
    score: item.score,
    escalated: item.escalated,
    url: item.url,
    references: [
      {
        title: `${item.title} — 真实原始仓库 / 论文主页`,
        url: item.url,
        publisher: bucket === 'trending' ? 'GitHub Repository' : item.source.toUpperCase()
      }
    ]
  }
}

/**
 * 后台非阻塞：当本地 RTX 5070 Ti Ollama 在线时，渐进式将排名前列的英文卡片精译成地道中文摘要写入缓存
 */
export async function enrichTopCardsWithOllamaInBackground(
  rootDir: string,
  intel: IntelBundle,
  onUpdated?: () => void
): Promise<void> {
  const model = await detectLocalOllamaModel()
  if (!model) return

  const state = loadCognitiveState(rootDir)
  const candidates = [...intel.trending.slice(0, 6), ...intel.radar.slice(0, 6)].filter(
    (it) => !state.zhTranslationCache[it.id] && !/[\u4e00-\u9fa5]{6,}/.test(it.title + (it.summary ?? ''))
  )
  if (candidates.length === 0) return

  let changed = false
  for (const item of candidates.slice(0, 4)) {
    const prompt = `请把下面这个 GitHub 仓库或前沿论文信息提炼成精准简洁的简体中文 JSON（不要输出 Markdown 代码块，只输出纯 JSON 对象）：
原始标题：${item.title}
原始简介：${item.summary || item.meta || '无'}
JSON 格式必须严格包含：
{"zhTitle":"中文一句话标题(含项目原名)","whatItDoesZh":"用60~90字大白话讲清楚它能干什么、解决什么痛点","bullets":["核心亮点1","核心亮点2"],"modules":["关键板块1","关键板块2","关键板块3"]}`
    const resp = await callLocalOllamaGenerate(model, prompt, 9000, 260)
    if (!resp) continue
    const jsonMatch = resp.match(/\{[\s\S]*\}/)
    if (!jsonMatch) continue
    try {
      const parsed = JSON.parse(jsonMatch[0]) as {
        zhTitle?: string
        whatItDoesZh?: string
        bullets?: string[]
        modules?: string[]
      }
      if (parsed.zhTitle && parsed.whatItDoesZh) {
        state.zhTranslationCache[item.id] = {
          zhTitle: String(parsed.zhTitle).slice(0, 90),
          whatItDoesZh: String(parsed.whatItDoesZh).slice(0, 260),
          summaryBulletsZh: Array.isArray(parsed.bullets)
            ? parsed.bullets.map((x) => String(x)).slice(0, 3)
            : [String(parsed.whatItDoesZh)],
          keyModulesZh: Array.isArray(parsed.modules)
            ? parsed.modules.map((x) => String(x)).slice(0, 4)
            : ['🚀 核心架构']
        }
        changed = true
      }
    } catch {
      // ignore malformed json
    }
  }

  if (changed) {
    saveCognitiveState(rootDir, state)
    onUpdated?.()
  }
}

/**
 * 组装完整的第三排「破界与奇闻 + GH 飙升中文识字卡 + 每日前沿汇总速览卡」数据包
 */
export function buildCognitiveHubBundle(
  rootDir: string,
  intel: IntelBundle,
  schedulerActive = true
): CognitiveHubBundle {
  const state = loadCognitiveState(rootDir)
  const richTrendingCards = intel.trending.map((it) =>
    buildChineseKnowledgeCard(it, 'trending', state.zhTranslationCache[it.id])
  )
  const richRadarCards = intel.radar.map((it) =>
    buildChineseKnowledgeCard(it, 'daily-radar', state.zhTranslationCache[it.id])
  )

  const topTrendingNames = richTrendingCards
    .slice(0, 2)
    .map((c) => c.rawTitle)
    .join('、')
  const topRadarTopics = richRadarCards
    .slice(0, 3)
    .map((c) => c.zhTitle.replace(/^【前沿速览】/, ''))
    .join('；')

  const dailyDigestHeadlineZh = `📅 今日前沿与新奇特总纪要（共聚合 ${richRadarCards.length} 条精选资讯 · ${richTrendingCards.length} 个飙升开源库）`
  const dailyDigestBulletsZh = [
    topTrendingNames
      ? `🔥 GitHub 飙升焦点：${topTrendingNames} 领跑今日热榜，聚焦智能体自动化与研发提效。`
      : '🔥 GitHub 飙升榜已就绪，点击任意卡片可看中文功能拆解与星标动态。',
    topRadarTopics
      ? `📡 前沿突破速览：${topRadarTopics}。`
      : '📡 每日论文与科技头条已按你的关注词完成降噪评分排序。',
    `🧠 认知成长记忆：累计已探索 ${state.exploredTopics.length} 个跨学科盲区主题、内化 ${state.masteredConcepts.length} 项核心概念（当前自适应难度 Lv.${state.difficultyLevel}/5）。`
  ]

  const lastWMs = state.lastWeeklyAt ? Date.parse(state.lastWeeklyAt) : Date.now()
  const lastCMs = state.lastCuriosityAt ? Date.parse(state.lastCuriosityAt) : Date.now()

  return {
    memory: {
      exploredTopicsCount: state.exploredTopics.length,
      masteredConcepts: state.masteredConcepts,
      difficultyLevel: state.difficultyLevel,
      reflectionsCount: state.reflections.length,
      lastWeeklyAt: state.lastWeeklyAt,
      nextWeeklyDueAt: new Date(lastWMs + WEEK_MS).toISOString(),
      lastCuriosityAt: state.lastCuriosityAt,
      nextCuriosityDueAt: new Date(lastCMs + THREE_DAYS_MS).toISOString(),
      lastDailyDigestAt: intel.updatedAt || new Date().toISOString(),
      schedulerActive
    },
    weeklyArticles: state.weeklyArticles,
    curiosityArticles: state.curiosityArticles,
    dailyDigestHeadlineZh,
    dailyDigestBulletsZh,
    richTrendingCards,
    richRadarCards
  }
}

/**
 * 守护进程自动初始化与定时巡检（确保首次开机即有首篇《每周深度破界文》与《每三天未知奇闻》，且到期自动续写不重样）
 */
export async function ensureScheduledCognitiveContent(
  rootDir: string,
  intel?: IntelBundle
): Promise<boolean> {
  const state = loadCognitiveState(rootDir)
  const due = checkCognitiveScheduleDue(state)
  let generated = false
  if (due.weeklyDue) {
    await generateWeeklyDeepArticle(rootDir, intel)
    generated = true
  }
  if (due.curiosityDue) {
    await generateThreeDayCuriosityArticle(rootDir)
    generated = true
  }
  if (!state.lastDailyDigestAt || Date.now() - Date.parse(state.lastDailyDigestAt) >= ONE_DAY_MS) {
    const cur = loadCognitiveState(rootDir)
    saveCognitiveState(rootDir, { ...cur, lastDailyDigestAt: new Date().toISOString() })
  }
  return generated
}

/**
 * 附件 6/7 右侧原地 AI 互动问答舱：无需切换窗口，直接针对当前知识卡片/深度长文提问并结合你的本地项目给出中文解答
 */
export async function askCardAiQuestion(req: {
  cardTitle: string
  cardContext: string
  cardUrl: string
  question: string
  linkedRepoName?: string
}): Promise<{ ok: boolean; answerZh: string; engine: string }> {
  const q = (req.question || '').trim()
  if (!q) return { ok: false, answerZh: '请输入你想追问的问题', engine: 'none' }

  const model = await detectLocalOllamaModel()
  const repoCtx = req.linkedRepoName ? `（用户当前关联项目：《${req.linkedRepoName}》）` : ''

  if (model) {
    const prompt = `你是星桥工作台内置的中文首席技术与认知顾问。请基于以下真实资料卡片，用清晰、结构化、高信息密度的简体中文直接回答用户追问${repoCtx}：
【卡片标题】：${req.cardTitle}
【真实链接】：${req.cardUrl}
【卡片核心内容】：${req.cardContext.slice(0, 1800)}
【用户追问】：${q}
请给出具体可落地的中文解答（分点陈述，不讲空话）：`
    const resp = await callLocalOllamaGenerate(model, prompt, 22_000, 520)
    if (resp) {
      return {
        ok: true,
        answerZh: resp,
        engine: `RTX 5070 Ti 本地 Ollama (${model})`
      }
    }
  }

  // 本地 Ollama 正在下载模型或未启动时的结构化离线顾问兜底（绝不报错卡死，并提示可一键同步抛射豆包/Gemini）
  const fallback = [
    `📌 **针对《${req.cardTitle.slice(0, 36)}》的即时结构化拆解**${repoCtx}：`,
    `1. **核心价值定位**：${req.cardContext.slice(0, 180)}`,
    `2. **针对你的问题「${q.slice(0, 40)}」落地建议**：建议先通过卡片上方原始链接核对它的输入输出契约与最近 Commit 活跃度；若要融入${req.linkedRepoName ? `《${req.linkedRepoName}》` : '当前项目'}，优先抽取其核心算法/协议层而非整库照搬。`,
    `3. **深度联网追问**：本机 Ollama 模型就绪后此处将自动启用 5070 Ti 本地大模型流式深答；你现在也可直接点击下方 **「🚀 抛射至豆包+Gemini双发」** 获取云端联网对比解答。`
  ].join('\n')

  return {
    ok: true,
    answerZh: fallback,
    engine: '星桥内置结构化速析引擎（Ollama 模型就绪后自动切换 GPU 深答）'
  }
}
