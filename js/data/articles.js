/*
 * kaoyan-reader 文章数据源
 * ------------------------------------------------------------
 * 数据与视图分离：本文件是唯一的内容入口，index.html / article.html / js/app.js
 * 不写死任何文章内容。新增文章只需向 window.ARTICLES 追加一个对象。
 *
 * 兼容性说明：用经典 script 标签 + 全局变量，不用 ES Module / fetch，
 * 这样双击 index.html（file:// 协议）也能正常加载，不受浏览器 CORS 限制。
 *
 * schema（每篇文章一个对象；v0.2 起新增字段全部「可选」，旧文章不填也能正常加载）：
 *   id, title, source, author, date, topic, level, wordCount, sourceUrl,
 *   category?:  'economist' | '考研精读'（缺省时按 source 自动推断，用于首页分类筛选）
 *   status?:    'draft'（草稿标记，首页显示「草稿」徽章并提示人工复核）
 *   draftNote?: 草稿提示文案
 *   paragraphs: [{ id, text, translation }]
 *   words:      [{ word, phonetic, pos, level, meaning, note, example, para }]
 *   phrases:    [{ phrase, meaning, note }]
 *   sentences:  [{ original, structure, grammar, translation, tip }]
 *   questions:  [{ type, stem, options, answer, analysis,
 *                  evidence?, thinking?, difficulty?, tip?,   // 考研应试解析字段
 *                  wrongOptions: [{ option, reason, trap, evidence? }] }]
 *   题型固定配比：1 细节题 + 1 推理判断题 + 1 主旨态度题 + 1 词义猜测题；
 *   trap 用考研标准陷阱名：偷换概念 / 无中生有 / 扩大范围 / 正反混淆 / 过度推理。
 *
 * 本地资源导入（安全限制）：浏览器在 file:// / GitHub Pages 下不能遍历本地磁盘目录
 * （如 D:\english-magazine\awesome-english-ebooks\01_economist）。网页端「导入文章」
 * 只能由用户手动选择单个 txt/md 文件；批量扫描请单独运行 node scripts/scan-economist.js
 * （--write 合并目录骨架，--merge 片段.js 合并网页下载的草稿）。
 * 导入只生成草稿，必须人工校验原文，补全生词、长难句、短语、考研习题与翻译后才能上线。
 *
 * 版权：外刊原文仅供个人学习研究，版权归原刊物所有，附 sourceUrl，不作商业用途。
 * AI 生成的译文、解析与题目务必人工复核后再入库提交。
 */

window.ARTICLES = [
  {
    id: '20250224-guardian-being-ordinary',
    title: 'Why we should stop wishing we were special and celebrate being ordinary',
    source: 'The Guardian',
    author: 'Moya Sarner',
    date: '2025-02-24',
    topic: '心理成长 / 价值观',
    level: '英语一',
    wordCount: 721,
    sourceUrl: 'https://www.theguardian.com/lifeandstyle/2025/feb/24/why-we-should-stop-wishing-we-were-special-and-celebrate-being-ordinary',

    paragraphs: [
      {
        id: 'P01',
        text: `Many of us suffer from a wish to be special. We toil away in the unconscious belief that a special person is a better person, and a special life is a better life. Whether that specialness is conferred by the glamour of celebrity or social media likes, or by the dignified success of reaching the top of your profession, or by the glow of being anointed head girl (no, I wasn't, and I'm not bitter about it, not at all), this craving to be raised above others, to be "the special one", can lie at the heart of everything we do.`,
        translation: `我们许多人都渴望成为特别的存在。我们在潜意识中不断努力，相信特别的人就是更优秀的人，特别的生活就是更美好的生活。无论这种特别感来自名人光环或社交媒体的点赞，还是来自攀上职业顶峰那种体面的成功，抑或是被选为女生代表（head girl，学习材料译作"班长"；不，我没选上，我一点也不介意，真的一点也不）的荣光，这种想被抬到他人之上、成为"那个特别的人"的渴望，可能正是我们所做一切的核心。`
      },
      {
        id: 'P02',
        text: `This wish might be lurking under the making and breaking of your relationships, as you seek the person who will make you feel special, and reject the ones who don't. It might hide in the extra hours you spend in the office to get something "just right" for your boss, rather than settling for good enough. It might ring out with the alarm that wakes you far too early to train for a marathon, or to perfect a yoga pose.`,
        translation: `这种愿望可能潜藏在你建立与结束一段段关系的过程之下——你寻觅那个能让你觉得自己特别的人，同时拒绝那些做不到这一点的人。它可能隐藏在你为老板把工作做到"尽善尽美"而加班的时间里，而非满足于"够好就行"。它也可能体现在那个过早叫醒你去训练马拉松、或去完善瑜伽姿势的闹钟声里。`
      },
      {
        id: 'P03',
        text: `I've been thinking about this a lot since becoming a mother. I think it is very natural to want your child to feel special, perhaps more special than others, so they can develop self-confidence. But I don't think real self-confidence comes from being elevated above others; it comes from knowing and being oneself and feeling loved for that in an ordinary way. It is not believing you are the best and striving to be that; it is understanding that you have value for being you. It is very easy to give a child, unconsciously, the impression that to be special, they need to try to be somebody else. Perhaps the most valuable gift you can give a child is the permission to be ordinary.`,
        translation: `自从做了母亲，我经常思考这个问题。想让孩子觉得自己特别、甚至比别人更特别以建立自信，我认为是很自然的。但我认为真正的自信并不来自被抬到他人之上；它来自认识自己、做自己，并以一种平凡的方式因这份真实而被爱。不是相信自己是最好的并为之奋斗，而是理解你因为是你自己而有价值。我们很容易在无意识中给孩子这样的印象：要变得特别，就得努力成为别人。也许你能给孩子的最珍贵礼物，就是允许他们平凡。`
      },
      {
        id: 'P04',
        text: `Trying to be special, to live a special life, can in reality take you further and further away from a better one. It is very easy to get caught up in who's climbing the ladder on LinkedIn and lose sight of the precious moments of the life you are actually living. It is quite possible the better life that you're trying to build by reading this article is already right in front of you; you just can't see it because you're trying to live a different one.`,
        translation: `努力变得特别、去过特别的生活，实际上可能让你离更美好的生活越来越远。人们很容易沉迷于关注谁在 LinkedIn 上步步高升，却忽略了自己正在经历的生活里那些珍贵时刻。很可能你想通过读这篇文章去构建的更好生活，其实早已就在眼前；只是因为你正忙着去过另一种生活，才看不见它。`
      },
      {
        id: 'P05',
        text: `Now that I have become aware of this part of myself that so craves that feeling, I don't seem so compelled to act on it. I cook simpler meals. I feel a lot more freedom when writing these columns. I feel less of a need to perform than I used to, and when I do feel that need, I can recognise it and respond differently (sometimes). I've also become much more aware of the beauty of ordinary moments that I am fortunate enough to experience every day. A cheeky glance from my daughter to her father; the "rrrrrp" of my cat as she jumps on the bed in the middle of the night and starts purring; opening a new book and realising I'm in safe hands, it's going to be good.`,
        translation: `如今我已意识到自己内心如此渴望这种特别感的那一部分，似乎不再那么执着于顺着它去做了。我做的饭菜更简单了。写这些专栏时感到更自由。不像以前那样需要刻意表现，当这种需求出现时，我能识别它并作出不同的回应（有时候）。我也更能体会自己有幸每天经历的平凡时刻之美：女儿朝父亲调皮的一瞥；猫半夜跳上床时那声"rrrrrp"和随之而来的呼噜；翻开一本新书，意识到可以放心读下去，这会是本好书。`
      },
      {
        id: 'P06',
        text: `There is a disturbing vulnerability that comes with an unconscious wish to feel special. It means you can easily be drawn into relationships built on sand – falling in love not with the other person, with who they are, but with yourself through their eyes. Someone who can make you feel like you are the most special person in the world – far more special than anyone else – can also just as easily make you feel like you are the dirt on the bottom of their shoe. And you might be inclined to believe that's who you are, too.`,
        translation: `潜意识里想感到特别的愿望，会带来一种令人不安的脆弱。这意味着你很容易被吸引进建立在沙土上的关系——爱上的不是对方本来的样子，而是通过他们眼中看到的自己。一个能让你觉得自己是世界上最特别的人——远比任何人都特别——的人，同样也能轻而易举地让你觉得自己像他们鞋底上的泥。而你可能也会倾向于相信，那就是真实的你。`
      },
      {
        id: 'P07',
        text: `It can be a huge relief to find a partner who can treat you in an ordinary way, as an ordinary person, as someone who does not need to be special and dazzling. At first, it might feel boring, if you're used to the cycle of idealisation followed by denigration. But after a while, you might realise that boring is just a denigration of something far more precious. You might have found someone who recognises you and loves you in your ordinariness. It might not always feel as exciting, but it can feel more real; it can feel like coming home.`,
        translation: `找到一个能以平常心待你、把你当作普通人而非必须特别耀眼的人的伴侣，可能是一种巨大的解脱。如果你习惯了从理想化到贬低的循环，一开始这也许会显得乏味。但过一阵子，你可能会意识到，所谓的乏味只是对更珍贵之物的一种看轻。你可能找到了一个能在你的平凡中看见你、爱你的人。这感觉未必总是那么激动人心，却更真实；像回到家的温暖。`
      }
    ],

    words: [
      {
        word: 'toil', phonetic: '/tɔɪl/', pos: 'v.', level: ['考研'],
        meaning: '苦干、辛劳地做（不作"劳苦"名词义）',
        note: 'toil away in/at 埋头苦干；阅读中常带"无意识、近乎徒劳的付出"色彩',
        example: 'We toil away in the unconscious belief that a special person is a better person.',
        para: 'P01'
      },
      {
        word: 'confer', phonetic: '/kənˈfɜː(r)/', pos: 'v.', level: ['考研', '六级'],
        meaning: '授予、赋予（僻义；常义为"协商"）',
        note: 'be conferred by 由……赋予；confer sth on/upon sb；真题高频于"权利、地位被外力给予"',
        example: 'Whether that specialness is conferred by the glamour of celebrity or social media likes...',
        para: 'P01'
      },
      {
        word: 'glamour', phonetic: '/ˈɡlæmə(r)/', pos: 'n.', level: ['考研'],
        meaning: '魅力、光环、吸引力',
        note: 'the glamour of celebrity；常与"表象 vs 实质"的对照逻辑同现',
        example: '...conferred by the glamour of celebrity or social media likes.',
        para: 'P01'
      },
      {
        word: 'dignified', phonetic: '/ˈdɪɡnɪfaɪd/', pos: 'adj.', level: ['考研'],
        meaning: '有尊严的、体面的',
        note: '词根 dign（价值、尊贵），串联 dignity / indignity / dignify',
        example: '...or by the dignified success of reaching the top of your profession.',
        para: 'P01'
      },
      {
        word: 'anoint', phonetic: '/əˈnɔɪnt/', pos: 'v.', level: ['考研'],
        meaning: '选定、指派（原义"涂油授职"的引申僻义）',
        note: 'be anointed + 职位（anointed head girl / anointed successor），暗示"由外力选中"',
        example: '...or by the glow of being anointed head girl.',
        para: 'P01'
      },
      {
        word: 'craving', phonetic: '/ˈkreɪvɪŋ/', pos: 'n.', level: ['考研'],
        meaning: '强烈的渴望',
        note: 'a craving for sth / a craving to be...；动词 crave；与 desire、urge 构成同义替换链',
        example: '...this craving to be raised above others, to be "the special one"...',
        para: 'P01'
      },
      {
        word: 'lurk', phonetic: '/lɜːk/', pos: 'v.', level: ['考研'],
        meaning: '潜伏、暗藏（多指隐患、动机）',
        note: 'lurk under / behind / in；真题常用于"风险或真实动机藏在表象之下"的推断题',
        example: 'This wish might be lurking under the making and breaking of your relationships.',
        para: 'P02'
      },
      {
        word: 'settle', phonetic: '/ˈsetl/', pos: 'v.', level: ['考研', '六级'],
        meaning: '勉强接受、将就（settle for，僻义；常义"解决、定居"）',
        note: 'settle for good enough 满足于"够好就行"；与 strive for 反义对照',
        example: '...rather than settling for good enough.',
        para: 'P02'
      },
      {
        word: 'elevate', phonetic: '/ˈelɪveɪt/', pos: 'v.', level: ['考研'],
        meaning: '抬高；提升（地位或评价）；引申"提拔"',
        note: 'be elevated above others；写作可替换 raise；elevated 还可表"偏高的"',
        example: 'I don\'t think real self-confidence comes from being elevated above others.',
        para: 'P03'
      },
      {
        word: 'strive', phonetic: '/straɪv/', pos: 'v.', level: ['考研', '六级'],
        meaning: '努力、力争',
        note: 'strive to do / strive for；写作中替换 try hard to',
        example: 'It is not believing you are the best and striving to be that.',
        para: 'P03'
      },
      {
        word: 'compel', phonetic: '/kəmˈpel/', pos: 'v.', level: ['考研'],
        meaning: '迫使、驱使',
        note: 'be/feel compelled to do；派生 compelling "令人信服的"是熟词僻义常客',
        example: '...I don\'t seem so compelled to act on it.',
        para: 'P05'
      },
      {
        word: 'perform', phonetic: '/pəˈfɔːm/', pos: 'v.', level: ['考研', '六级'],
        meaning: '刻意表现、做给人看（僻义；常义"执行、演出"）',
        note: 'a need to perform；与 perform a task / perform well 的执行义区分',
        example: 'I feel less of a need to perform than I used to.',
        para: 'P05'
      },
      {
        word: 'recognise', phonetic: '/ˈrekəɡnaɪz/', pos: 'v.', level: ['考研'],
        meaning: '认可、承认（僻义；常义"认出"）',
        note: 'recognise the value / need of；此处与 in one\'s ordinariness 搭配',
        example: 'You might have found someone who recognises you and loves you in your ordinariness.',
        para: 'P07'
      },
      {
        word: 'inclined', phonetic: '/ɪnˈklaɪnd/', pos: 'adj.', level: ['考研'],
        meaning: '倾向于……的',
        note: 'be inclined to do / be inclined to believe；态度题高频信号，表委婉倾向而非绝对判断',
        example: 'And you might be inclined to believe that\'s who you are, too.',
        para: 'P06'
      },
      {
        word: 'disturbing', phonetic: '/dɪˈstɜːbɪŋ/', pos: 'adj.', level: ['考研', '六级'],
        meaning: '令人不安的',
        note: 'disturb 除"打扰"外常考"扰乱、使焦虑"；态度题负向信号词',
        example: 'There is a disturbing vulnerability that comes with an unconscious wish to feel special.',
        para: 'P06'
      },
      {
        word: 'vulnerability', phonetic: '/ˌvʌlnərəˈbɪləti/', pos: 'n.', level: ['考研'],
        meaning: '脆弱（性）、易受伤害',
        note: 'vulnerable to；"易受影响 / 风险暴露"类高频词族',
        example: 'There is a disturbing vulnerability that comes with an unconscious wish to feel special.',
        para: 'P06'
      },
      {
        word: 'dazzling', phonetic: '/ˈdæzlɪŋ/', pos: 'adj.', level: ['考研'],
        meaning: '耀眼的、令人赞叹的',
        note: 'dazzle v. 使目眩、使惊叹；本文与 ordinary 构成全文反义轴',
        example: '...as someone who does not need to be special and dazzling.',
        para: 'P07'
      },
      {
        word: 'idealisation', phonetic: '/aɪˌdiːəlaɪˈzeɪʃn/', pos: 'n.', level: ['考研'],
        meaning: '理想化',
        note: 'the cycle of idealisation followed by denigration；心理类阅读常与"贬低"成对出现',
        example: '...if you\'re used to the cycle of idealisation followed by denigration.',
        para: 'P07'
      },
      {
        word: 'denigration', phonetic: '/ˌdenɪˈɡreɪʃn/', pos: 'n.', level: ['考研'],
        meaning: '贬低、诋毁',
        note: 'denigrate v.；词义猜测题可借上下文反义对照推出',
        example: '...boring is just a denigration of something far more precious.',
        para: 'P07'
      },
      {
        word: 'ordinariness', phonetic: '/ˈɔːdɪn(ə)rinəs/', pos: 'n.', level: ['考研'],
        meaning: '平凡、普通',
        note: 'in one\'s ordinariness；ordinary 的名词化，本文主旨词',
        example: 'You might have found someone who recognises you and loves you in your ordinariness.',
        para: 'P07'
      },
      {
        word: 'relief', phonetic: '/rɪˈliːf/', pos: 'n.', level: ['考研', '六级'],
        meaning: '宽慰、解脱（僻义；常义"缓解、救济"）',
        note: 'it can be a huge relief to do；表"负面状态解除"，是态度正向信号',
        example: 'It can be a huge relief to find a partner who can treat you in an ordinary way.',
        para: 'P07'
      }
    ],

    phrases: [
      { phrase: 'toil away in/at', meaning: '在……中埋头苦干', note: '阅读识别：暗示付出是无意识甚至徒劳的，常为作者隐含批评处' },
      { phrase: 'lie at the heart of', meaning: '处于……的核心', note: '写作可迁移：议论文点明核心矛盾；阅读中是定位主旨的信号' },
      { phrase: 'settle for', meaning: '勉强接受、将就', note: '阅读识别 + 写作可迁移：与 strive for 对照可写"不将就 vs 过度追求"的辩证段' },
      { phrase: 'rather than', meaning: '而非、而不是', note: '阅读识别：对比逻辑信号，细节题常在此设正反倒置陷阱' },
      { phrase: 'ring out with', meaning: '（声音）清晰地响起、体现在……里', note: '阅读识别：此处为引申用法，不宜直译成"响铃"' },
      { phrase: 'get caught up in', meaning: '陷入、沉迷于', note: '写作可迁移：社会现象类作文描述"沉迷比较、攀比"' },
      { phrase: 'lose sight of', meaning: '忽视、看不见', note: '写作可迁移：与 get caught up in 连用构成一因一果的对照句' },
      { phrase: 'in reality', meaning: '实际上、现实中', note: '阅读识别：转折 / 对比信号，后面常是作者真正主张' },
      { phrase: 'now that', meaning: '既然、由于', note: '阅读识别：引导原因状语从句，是推断"作者为何改变"的题眼' },
      { phrase: 'act on', meaning: '依照……行事、把……付诸行动', note: '阅读识别：此处 act on it 指"顺着这种渴望去做"' },
      { phrase: 'be drawn into', meaning: '被吸引进、卷入', note: '阅读识别：被动语态 + 负面语境，暗示主体缺乏主动判断' },
      { phrase: 'be inclined to', meaning: '倾向于', note: '阅读识别：态度题里表"委婉倾向"，不能读成"必然"' },
      { phrase: 'come with', meaning: '随……而来、伴随产生', note: '阅读识别：把抽象名词与后果挂钩（a vulnerability that comes with...）' },
      { phrase: 'be used to', meaning: '习惯于', note: '阅读识别：与 used to do 区分，if 条件句内的限定范围不可扩大' },
      { phrase: 'in safe hands', meaning: '稳妥可靠、可放心', note: '阅读识别：本文引申为"这是本值得信赖的好书"，属语境义而非字面义' },
      { phrase: 'the permission to be ordinary', meaning: '允许平凡', note: '写作可迁移："抽象名词 + 不定式后置定语"是教育类作文高分表达' }
    ],

    sentences: [
      {
        original: `Whether that specialness is conferred by the glamour of celebrity or social media likes, or by the dignified success of reaching the top of your profession, or by the glow of being anointed head girl (no, I wasn't, and I'm not bitter about it, not at all), this craving to be raised above others, to be "the special one", can lie at the heart of everything we do.`,
        structure: '主句：this craving ... can lie at the heart of everything (that) we do；让步状语从句：Whether ... is conferred by A, or by B, or by C（whether...or 表"无论……还是……"）；平行结构：三个 by 短语并列，reaching... 与 being anointed... 为动名词短语作 of 的宾语；非谓语：过去分词 conferred 构成被动，不定式 to be raised above others 与 to be "the special one" 并列作 craving 的后置定语；插入语：括号内自嘲把从句与主句分割；定语从句：(that) we do 修饰 everything，关系代词作宾语被省略。',
        grammar: 'whether...or 让步状语从句 + 介词短语平行结构 + 插入语分割 + 省略关系代词的定语从句 + 不定式作后置定语',
        translation: '无论这种"特别感"是名人光环或社交媒体点赞赋予的，还是攀上职业顶峰那种体面的成功赋予的，抑或是被选为女生代表（不，我没选上，我一点也不介意，真的一点也不）的荣光赋予的，这种想要被抬到他人之上、成为"那个特别的人"的渴望，可能正是我们所做一切的核心。',
        tip: '细节题常问"特别感有哪些来源"，把三种来源改成"唯一来源"即典型范围缩小；括号自嘲的语气可出态度题，考"作者是否真的介意"；解题关键是先剥离插入语、找到主句谓语 can lie。'
      },
      {
        original: `This wish might be lurking under the making and breaking of your relationships, as you seek the person who will make you feel special, and reject the ones who don't.`,
        structure: '主句：This wish might be lurking under the making and breaking of your relationships（making and breaking 为并列动名词作介词 under 的宾语）；状语从句：as you seek the person ... and reject the ones ...（时间 / 伴随，兼有原因意味，含并列谓语 seek 与 reject）；定语从句一：who will make you feel special 修饰 the person；定语从句二：who don\'t 修饰 the ones，其后省略 make you feel special。',
        grammar: 'as 引导状语从句 + 定语从句 + 并列谓语 + 定语从句中的动词省略（助动词代动词）',
        translation: '这种愿望可能就潜藏在你建立与结束一段段关系的过程之下——你寻觅那个能让你觉得自己特别的人，同时拒绝那些做不到这一点的人。',
        tip: '细节题考"这种愿望在人际关系中如何体现"，干扰项几乎必把 reject the ones who don\'t 反说成"拒绝让你觉得自己特别的人"，属正反倒置式偷换概念；补全 who don\'t 后的省略成分是解题关键。'
      },
      {
        original: `But I don't think real self-confidence comes from being elevated above others; it comes from knowing and being oneself and feeling loved for that in an ordinary way.`,
        structure: '分句一：I don\'t think (that) real self-confidence comes from being elevated above others（否定转移：形式否定 think，语义否定从句）；分句二：分号后 it comes from knowing ... and being ... and feeling loved ...（it 指代 real self-confidence）；非谓语：being elevated 为动名词被动式，knowing / being / feeling 三个动名词并列作 from 的宾语；对照逻辑：not...but 语义由"否定 + 分号并列肯定句"实现。',
        grammar: '否定转移 + 动名词（含被动式）并列 + 分号连接并列分句 + 隐含 not...but 对照逻辑',
        translation: '但我认为真正的自信并不来自被抬到他人之上；它来自认识自己、做自己，并以一种平凡的方式因这份真实而被爱。',
        tip: '推理与主旨题都爱考"真正的自信从何而来"，干扰项常把被否定的 being elevated above others 说成作者主张（正反倒置 / 偷换概念），或把"平凡地被爱"扩大成"必须放弃一切努力"（范围扩大）；看到 I don\'t think 要立刻把否定还原到从句。'
      },
      {
        original: `It is quite possible the better life that you're trying to build by reading this article is already right in front of you; you just can't see it because you're trying to live a different one.`,
        structure: '主句框架：It is quite possible (that)...（it 作形式主语，that 引导的主语从句省略连接词）；从句主语：the better life，从句谓语：is already right in front of you；定语从句（造成主谓分割）：that you\'re trying to build by reading this article 修饰 the better life，that 作 build 的宾语；分号后并列分句：you just can\'t see it + because 引导原因状语从句；非谓语：reading this article 为动名词作介词 by 的宾语。',
        grammar: '形式主语 + 省略 that 的主语从句 + 定语从句造成的主谓分割 + 原因状语从句 + 分号并列',
        translation: '很可能，你想通过读这篇文章去构建的那种更好的生活，其实早已就在你眼前；只是因为你正忙着去过另一种生活，才看不见它。',
        tip: '推断题常问"人为什么看不见更好的生活"；干扰项把 by reading this article 当成作者推荐的途径（无中生有 / 过度推理），实际作者恰恰在说"不必再向外求"。断开定语从句、把 the better life 与 is already... 接上是唯一解法。'
      },
      {
        original: `Someone who can make you feel like you are the most special person in the world – far more special than anyone else – can also just as easily make you feel like you are the dirt on the bottom of their shoe.`,
        structure: '主句：Someone ... can also just as easily make you feel like ...（主语 Someone，谓语 can ... make）；定语从句：who can make you feel like you are the most special person in the world 修饰 Someone；插入语（分割主谓）：破折号之间的 far more special than anyone else，为比较结构作补充强调；宾语从句：feel like (that) you are ... 两处；呼应结构：just as easily 与定语从句中的 can make 构成"同样轻易地"的对照。',
        grammar: '定语从句 + 破折号插入语分割主谓 + 比较级 + feel like 引导宾语从句 + 隐喻修辞',
        translation: '一个能让你觉得自己是世界上最特别的人——远比任何人都特别——的人，同样也能轻而易举地让你觉得自己像他们鞋底上的泥。',
        tip: '词义猜测 / 推理题常考 "the dirt on the bottom of their shoe" 的比喻义与前后的情感落差；干扰项把"能让你特别"扩大成"能给你稳定自尊"（范围扩大 / 过度推理），而本句恰恰论证脆弱性。'
      }
    ],

    questions: [
      {
        type: '细节题',
        stem: 'According to Paragraphs 1–2, the wish to be special may show up in ______.',
        options: [
          'A. working extra hours to get something "just right" for one\'s boss rather than settling for good enough',
          'B. avoiding social media likes on purpose so as to remain ordinary',
          'C. deriving specialness solely from the glamour of celebrity',
          'D. breaking off relationships with those who make you feel special'
        ],
        answer: 'A',
        analysis: '定位句（P02）："It might hide in the extra hours you spend in the office to get something \'just right\' for your boss, rather than settling for good enough." A 为该句同义改写，work extra hours ≈ spend the extra hours，且保留 rather than 的对比逻辑。命题思路：定位第 2 段三个 "It might..." 排比句，正确项同义改写，干扰项覆盖无中生有、范围缩小、正反倒置；训练"回原文核对限定词（solely）与从句否定（don\'t）"。',
        wrongOptions: [
          { option: 'B', reason: '原文只把 social media likes 列为"特别感的来源之一"，从未说为保持平凡而主动回避点赞，属原文没有的信息', trap: '无中生有' },
          { option: 'C', reason: '第 1 段 Whether...or...or... 明列三种来源，solely 把并列范围压缩成唯一一项（范围缩小）', trap: '范围扩大' },
          { option: 'D', reason: '原文是 reject the ones who don\'t（拒绝那些不能让你感到特别的人），选项把定语从句的否定对象换成了"让你感到特别的人"，正反倒置', trap: '偷换概念' }
        ]
      },
      {
        type: '推理判断题',
        stem: 'It can be inferred from Paragraphs 3–4 that ______.',
        options: [
          'A. making children feel superior to others is the way to build real self-confidence',
          'B. the author holds that parents should push their children to strive to be the best',
          'C. the effort to be special may keep people from appreciating the life they already have',
          'D. reading self-improvement articles is the most reliable way to build a better life'
        ],
        answer: 'C',
        analysis: '定位句（P04）："Trying to be special, to live a special life, can in reality take you further and further away from a better one." 与 "get caught up in who\'s climbing the ladder on LinkedIn and lose sight of the precious moments of the life you are actually living."，并由 P03 "the permission to be ordinary" 支撑。C 是"追求特别 → 看不见当下"的适度概括。命题思路：答案须由第 3、4 段合起来推出，但只做一步概括；错误项分别把否定当肯定、添加未出现的主张、把委婉表述升级为绝对化结论，体现"推一步即可，推两步即错"。',
        wrongOptions: [
          { option: 'A', reason: 'P03 明确 "I don\'t think real self-confidence comes from being elevated above others"，选项把被作者否定的说法当成其主张', trap: '偷换概念' },
          { option: 'B', reason: '作者说 "It is not believing you are the best and striving to be that"，并提醒不要给孩子"要特别就得成为别人"的印象，原文无此主张', trap: '无中生有' },
          { option: 'D', reason: '原文只说"你想靠读这篇文章构建的更好生活其实已在眼前"，从未评价阅读此类文章是最可靠途径，most reliable 是不受支撑的绝对化推断', trap: '过度推理' }
        ]
      },
      {
        type: '主旨态度题',
        stem: 'The author\'s attitude towards the craving to be special is best described as ______.',
        options: ['A. positive', 'B. critical', 'C. neutral', 'D. objective'],
        answer: 'B',
        analysis: '定位句（P06）："There is a disturbing vulnerability that comes with an unconscious wish to feel special."、"relationships built on sand"；P04 "take you further and further away from a better one"；P05 "I don\'t seem so compelled to act on it." 评价性词与"摆脱这种渴望"的自我转变共同指向批判性反思，且以自省口吻展开，属 critical 而非激烈否定。命题思路：态度题抓评价性形容词与转折词，不被委婉情态动词骗向 neutral / objective；四项均为考研标准态度词。',
        wrongOptions: [
          { option: 'A', reason: 'positive 与全文评价性词直接相反，作者把这种渴望与脆弱、损失、看不见当下相联系，从未肯定它', trap: '无中生有' },
          { option: 'C', reason: '把"语气温和、多用 might / perhaps"误当成"没有立场"；作者明确提出 the permission to be ordinary 这一价值主张', trap: '偷换概念' },
          { option: 'D', reason: '把第一人称反思、育儿与伴侣的私人经历误判为客观报道式立场', trap: '偷换概念' }
        ]
      },
      {
        type: '词义猜测题',
        stem: 'The word "denigration" (Para. 7) is closest in meaning to ______.',
        options: ['A. appreciation', 'B. belittlement', 'C. idealisation', 'D. recognition'],
        answer: 'B',
        analysis: '定位句（P07）："At first, it might feel boring, if you\'re used to the cycle of idealisation followed by denigration." 与 "you might realise that boring is just a denigration of something far more precious." 由 idealisation → denigration 的先后对立、以及 boring 对 far more precious 之物构成"看轻"，可推出 denigration = belittlement，并与 P06 "the dirt on the bottom of their shoe" 的情感落差互证。命题思路：词义猜测不靠词汇量，靠上下文对照关系与搭配宾语；干扰项刻意从同段摘词，检验是否真的做了逻辑推断。',
        wrongOptions: [
          { option: 'A', reason: 'appreciation 与 far more precious 被"看轻"的逻辑相反，属反向褒义干扰', trap: '偷换概念' },
          { option: 'C', reason: 'idealisation 是同段出现的原词，但 followed by 表明二者是循环中的先后对立两端，取同段熟词作同义项是典型陷阱', trap: '偷换概念' },
          { option: 'D', reason: '可由末句 recognises you and loves you 联想而来，但那是"在平凡中看见并爱你"的正面结果，与 denigration 无同义关系', trap: '无中生有' }
        ]
      }
    ]
  },
  {
    "id": "20241230-economist-nordic-companies",
    "title": "Why are Nordic companies so successful?",
    "source": "The Economist",
    "author": "",
    "date": "2024-12-30",
    "topic": "经济 / 企业管理",
    "level": "英语一",
    "wordCount": 665,
    "sourceUrl": "https://www.economist.com/business/2024/12/30/why-are-nordic-companies-so-successful",
    "category": "economist",
    "paragraphs": [
      {
        "id": "P01",
        "text": "What is true of Denmark is true of Finland, Norway and Sweden. The four largest Nordic countries account for about 1% of the world's GDP and 0.3% of its population. Yet they have produced an impressive list of corporate giants. Lego is the planet's biggest toymaker by revenue; IKEA is its biggest maker of furniture (and, thanks to Swedish meatballs, its sixth-largest restaurant chain). The Nordics are home to leading manufacturers of everything from machinery (Atlas Copco) and telecoms equipment (Nokia and Ericsson) to seatbelts (Autoliv) and lifts (KONE). The region has also produced the world's biggest music-streaming company (Spotify) and its largest buy-now-pay-later service (Klarna). Novo Nordisk, a Danish pioneer in weight-loss drugs, is Europe's most valuable firm, even after its shares slumped in December in response to disappointing trial results for a new drug.",
        "translation": "丹麦如此，芬兰、挪威和瑞典亦如此。北欧四个最大的国家约占全球 GDP 的 1%、全球人口的 0.3%，却孕育出一串令人瞩目的企业巨头。按营收计，乐高是全球最大的玩具制造商；宜家是全球最大的家具制造商（凭借瑞典肉丸，还是全球第六大餐饮连锁）。从机械（阿特拉斯·科普柯）、电信设备（诺基亚与爱立信）到安全带（奥托立夫）和电梯（通力），北欧拥有一众领先制造商。这里还诞生了全球最大的音乐流媒体公司（Spotify）和最大的\"先买后付\"服务商（Klarna）。诺和诺德是丹麦减肥药领域的先驱，即便 12 月因一款新药试验结果令人失望而股价大跌，它仍是欧洲市值最高的公司。"
      },
      {
        "id": "P02",
        "text": "Nordic firms have outperformed those from the rest of Europe over the past decade. In all four countries, listed non-financial firms have generated greater shareholder returns than the European average over the past ten years (see chart 1). Today Nordic firms make up about 13% of the MSCI Europe, an index of the continent's most valuable companies, up from 10% five years ago. That is now about the same share as German firms.",
        "translation": "过去十年，北欧企业的表现优于欧洲其他地区的企业。四个国家的上市非金融企业在过去十年创造的股东回报均高于欧洲平均水平（见图 1）。如今北欧企业约占 MSCI 欧洲指数（囊括欧洲大陆最具价值公司的指数）的 13%，高于五年前的 10%，这一占比现已与德国企业大致相当。"
      },
      {
        "id": "P03",
        "text": "Nordic companies also stack up well against their global peers in the same sectors. We compared the region's 20 most valuable listed companies with their main overseas rivals on a number of measures. On average the Nordic firms generated operating margins that were seven percentage points higher than the median of their peer set in 2023, with returns on invested capital five percentage points higher. Debt relative to operating profits (before depreciation and amortisation) was lower for 14 of the 20 companies we examined when compared against their rivals. Annual sales growth was about on par with the competition.",
        "translation": "与同行业的全球同行相比，北欧公司同样毫不逊色。我们把该地区市值最高的 20 家上市公司与其主要海外对手在一系列指标上作了比较。2023 年，北欧公司的平均营业利润率比同组企业的中位数高出 7 个百分点，投入资本回报率高出 5 个百分点。在我们考察的 20 家公司中，有 14 家的债务相对于营业利润（未扣除折旧与摊销）低于对手。年度销售增长则与竞争者大致持平。"
      },
      {
        "id": "P04",
        "text": "Of course, not every Nordic business has been a success. Northvolt, a battery-maker, recently collapsed into bankruptcy. Nokia's handset business was crushed by the iPhone. There is also an element of luck to the Nordics' success. The region is blessed with access to vast natural resources, including timber, iron ore and—particularly in Norway—oil and gas. Even so, the outperformance of Nordic companies is striking. What explains it?",
        "translation": "当然，并非每家北欧企业都成功了。电池制造商 Northvolt 最近破产；诺基亚的手机业务被 iPhone 击垮。北欧的成功也有运气成分：该地区有幸拥有广袤的自然资源，包括木材、铁矿石，以及（尤其在挪威）石油和天然气。即便如此，北欧企业的超额表现依然显著。原因何在？"
      },
      {
        "id": "P05",
        "text": "One factor is that Nordic businessmen, like their Viking ancestors, are foreign adventurers. \"Our smallness is a blessing in the sense that it makes the international outlook obligatory,\" says Mr Aarup-Andersen. Among the Nordics' ten most valuable companies for which data are available, the median share of revenues generated at home is just 2%, compared with 12% for their counterparts in the rest of Europe and 46% for those in America. Anders Boyer, chief financial officer of Pandora, the world's largest jewellery-maker by volume, says that his firm went from a single store in Copenhagen to a global operation in seven or eight years. Today Denmark accounts for 1% of its sales.",
        "translation": "一个因素在于，北欧商人与其维京祖先一样，是向海外闯荡的冒险者。\"我们之小是一种幸事，因为它让国际视野成为必需\"，阿鲁普-安德森先生说。在有数据可查的北欧十大市值公司中，本国营收占比的中位数仅为 2%，而欧洲其他地区的同类企业为 12%，美国企业为 46%。按销量计全球最大珠宝制造商潘多拉的首席财务官安德斯·博耶说，公司用七八年时间就从哥本哈根的一家门店变成全球性经营。如今丹麦只占其销售额的 1%。"
      },
      {
        "id": "P06",
        "text": "A second factor is that Nordic firms have long been enthusiastic adopters of technology. Shortly after the second world war Lego's founder changed the toymaker's material of choice from wood after playing with a new-fangled plastic-moulding machine (it cost a year's worth of sales). Today that spirit persists. Data from Eurostat, a statistics agency, show that 45% of firms in the European Union that employ more than ten people pay for cloud-computing services. The average across the four Nordic countries, which top the ranking, is 73% (see chart 2).",
        "translation": "第二个因素是，北欧企业历来热衷于采用新技术。二战后不久，乐高创始人在摆弄一台新式的塑料成型机（花掉了一整年的销售额）之后，把公司的用料从木材换掉了。这种精神延续至今。欧盟统计局的数据显示，在欧盟雇员超过 10 人的企业中，有 45% 付费使用云计算服务；而排名最靠前的北欧四国，平均比例是 73%（见图 2）。"
      },
      {
        "id": "P07",
        "text": "The Nordic fervour for technology is also visible in the region's thriving startup scene. Among European cities, only London, Paris and Berlin attract more venture-capital funding than Stockholm, which has far fewer people. Helsinki is awash with games developers, including Rovio, maker of \"Angry Birds\", and Supercell, creator of \"Clash of the Clans\". Nordic entrepreneurs these days may find it less daunting to take risks knowing that, should they fail, they will have access to generous unemployment benefits and well-functioning public health-care and education systems.",
        "translation": "北欧对技术的热情，也体现在该地区兴旺的创业生态中。在欧洲城市中，只有伦敦、巴黎和柏林吸引的风险投资多于斯德哥尔摩，而后者人口要少得多。赫尔辛基遍布游戏开发商，包括《愤怒的小鸟》制作方 Rovio 和《部落冲突》开发商 Supercell。如今的北欧创业者或许觉得冒险没那么可怕，因为他们知道，即便失败，也能享受丰厚的失业救济以及运转良好的公共医疗与教育体系。"
      }
    ],
    "words": [
      {
        "word": "account",
        "phonetic": "/əˈkaʊnt/",
        "pos": "v.",
        "level": [
          "考研"
        ],
        "meaning": "（account for）占比；解释，说明原因（熟词僻义，非\"账户\"）",
        "note": "account for 1% of GDP；阅读数据题定位信号，写作可替换 explain / make up",
        "example": "The four largest Nordic countries account for about 1% of the world's GDP.",
        "para": "P01"
      },
      {
        "word": "revenue",
        "phonetic": "/ˈrevənjuː/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "营收，营业收入（区别于 profit 利润）",
        "note": "by revenue 按营收计；share of revenues 营收占比；财经阅读高频",
        "example": "Lego is the planet's biggest toymaker by revenue.",
        "para": "P01"
      },
      {
        "word": "slump",
        "phonetic": "/slʌmp/",
        "pos": "v./n.",
        "level": [
          "考研"
        ],
        "meaning": "（股价、销量）暴跌；低迷",
        "note": "shares slumped in response to...；in response to 常作因果题定位词",
        "example": "even after its shares slumped in December",
        "para": "P01"
      },
      {
        "word": "outperform",
        "phonetic": "/ˌaʊtpəˈfɔːm/",
        "pos": "v.",
        "level": [
          "考研"
        ],
        "meaning": "表现优于，跑赢（同业 / 大盘）",
        "note": "outperformance n. 超额表现；比较类细节题高频",
        "example": "Nordic firms have outperformed those from the rest of Europe.",
        "para": "P02"
      },
      {
        "word": "index",
        "phonetic": "/ˈɪndeks/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "指数；索引（熟词僻义）",
        "note": "MSCI Europe, an index of... 为同位语解释结构",
        "example": "an index of the continent's most valuable companies",
        "para": "P02"
      },
      {
        "word": "stack",
        "phonetic": "/stæk/",
        "pos": "v.",
        "level": [
          "考研"
        ],
        "meaning": "（stack up well against）与……相比不落下风；堆放",
        "note": "stack up well against global peers；比较与评价信号",
        "example": "Nordic companies also stack up well against their global peers.",
        "para": "P03"
      },
      {
        "word": "median",
        "phonetic": "/ˈmiːdiən/",
        "pos": "n./adj.",
        "level": [
          "考研"
        ],
        "meaning": "中位数（的）（区别于 average 平均数）",
        "note": "图表数据题常考 median / average 偷换",
        "example": "seven percentage points higher than the median of their peer set",
        "para": "P03"
      },
      {
        "word": "par",
        "phonetic": "/pɑː(r)/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "（on par with）与……持平；同等水平",
        "note": "about on par with the competition；写作可替换 as good as",
        "example": "Annual sales growth was about on par with the competition.",
        "para": "P03"
      },
      {
        "word": "collapse",
        "phonetic": "/kəˈlæps/",
        "pos": "v./n.",
        "level": [
          "考研"
        ],
        "meaning": "倒闭，崩溃；垮塌",
        "note": "collapse into bankruptcy；让步段常见\"例外\"信号",
        "example": "Northvolt, a battery-maker, recently collapsed into bankruptcy.",
        "para": "P04"
      },
      {
        "word": "blessed",
        "phonetic": "/blest/",
        "pos": "adj.",
        "level": [
          "六级",
          "考研"
        ],
        "meaning": "有幸拥有……的（be blessed with）",
        "note": "be blessed with access to vast natural resources；写作可迁移",
        "example": "The region is blessed with access to vast natural resources.",
        "para": "P04"
      },
      {
        "word": "striking",
        "phonetic": "/ˈstraɪkɪŋ/",
        "pos": "adj.",
        "level": [
          "考研"
        ],
        "meaning": "显著的，引人注目的（非\"打击的\"）",
        "note": "even so, ... is striking 为转折后作者强调点，态度题定位词",
        "example": "Even so, the outperformance of Nordic companies is striking.",
        "para": "P04"
      },
      {
        "word": "obligatory",
        "phonetic": "/əˈblɪɡətri/",
        "pos": "adj.",
        "level": [
          "考研"
        ],
        "meaning": "必须的，义务性的",
        "note": "make + 宾语 + 宾补结构；in the sense that 引导解释",
        "example": "it makes the international outlook obligatory",
        "para": "P05"
      },
      {
        "word": "counterpart",
        "phonetic": "/ˈkaʊntəpɑːt/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "对应的人 / 机构，同类对手方",
        "note": "compared with ... for their counterparts；比较题定位词",
        "example": "compared with 12% for their counterparts in the rest of Europe",
        "para": "P05"
      },
      {
        "word": "adopter",
        "phonetic": "/əˈdɒptə(r)/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "采用者，采纳者（adopt 熟词僻义：采用，非\"收养\"）",
        "note": "enthusiastic adopters of technology；写作可迁移",
        "example": "Nordic firms have long been enthusiastic adopters of technology.",
        "para": "P06"
      },
      {
        "word": "new-fangled",
        "phonetic": "/ˌnjuː ˈfæŋɡld/",
        "pos": "adj.",
        "level": [
          "考研"
        ],
        "meaning": "新式的，新奇的（常带轻微不以为然的口吻）",
        "note": "作者用词的褒贬色彩可作态度题线索",
        "example": "a new-fangled plastic-moulding machine",
        "para": "P06"
      },
      {
        "word": "fervour",
        "phonetic": "/ˈfɜːvə(r)/",
        "pos": "n.",
        "level": [
          "考研"
        ],
        "meaning": "热情，狂热",
        "note": "fervour for technology；抽象名词，主旨归纳要点",
        "example": "The Nordic fervour for technology is also visible",
        "para": "P07"
      },
      {
        "word": "awash",
        "phonetic": "/əˈwɒʃ/",
        "pos": "adj.",
        "level": [
          "考研"
        ],
        "meaning": "（be awash with）充斥着，满是",
        "note": "be awash with games developers；写作可替换 full of",
        "example": "Helsinki is awash with games developers",
        "para": "P07"
      },
      {
        "word": "daunting",
        "phonetic": "/ˈdɔːntɪŋ/",
        "pos": "adj.",
        "level": [
          "考研"
        ],
        "meaning": "令人望而生畏的，让人怯步的",
        "note": "find it less daunting to do（形式宾语）；词义猜测题高频",
        "example": "may find it less daunting to take risks",
        "para": "P07"
      }
    ],
    "phrases": [
      {
        "phrase": "account for",
        "meaning": "（比例上）占；解释……的原因",
        "note": "阅读识别：数据 / 因果题定位；写作可迁移：说明占比与归因"
      },
      {
        "phrase": "be true of",
        "meaning": "对……同样成立",
        "note": "阅读识别：由个例推广到整体的信号，警惕范围扩大陷阱"
      },
      {
        "phrase": "be home to",
        "meaning": "是……的所在地 / 发源地",
        "note": "写作可迁移：替换 there are many ... in"
      },
      {
        "phrase": "make up",
        "meaning": "构成，占（比例）",
        "note": "阅读识别：与 account for 同义替换"
      },
      {
        "phrase": "stack up well against",
        "meaning": "与……相比毫不逊色",
        "note": "写作可迁移：比较论证常用；阅读识别：比较结论句"
      },
      {
        "phrase": "on a number of measures",
        "meaning": "在一系列指标上",
        "note": "阅读识别：数据比较范围限定词，干扰项常在此扩大或缩小范围"
      },
      {
        "phrase": "on par with",
        "meaning": "与……持平",
        "note": "写作可迁移；阅读识别：与 higher / lower 形成对照"
      },
      {
        "phrase": "be blessed with",
        "meaning": "有幸拥有",
        "note": "写作可迁移；阅读识别：让步段中的\"运气 / 外部条件\""
      },
      {
        "phrase": "in the sense that",
        "meaning": "因为，从……意义上说",
        "note": "阅读识别：解释 / 因果信号，常作推理题定位点"
      },
      {
        "phrase": "go from ... to ...",
        "meaning": "从……发展为……",
        "note": "写作可迁移：描述变化轨迹"
      },
      {
        "phrase": "take risks",
        "meaning": "承担风险，冒险",
        "note": "写作可迁移：创业 / 创新类话题"
      },
      {
        "phrase": "have access to",
        "meaning": "能够获得 / 使用",
        "note": "阅读识别：条件与保障；写作可迁移：社会政策类作文"
      }
    ],
    "sentences": [
      {
        "original": "Novo Nordisk, a Danish pioneer in weight-loss drugs, is Europe's most valuable firm, even after its shares slumped in December in response to disappointing trial results for a new drug.",
        "structure": "主句：Novo Nordisk is Europe's most valuable firm；同位语（插入语）：a Danish pioneer in weight-loss drugs，用逗号与主语分割；让步状语从句：even after its shares slumped in December；介词短语作原因状语：in response to disappointing trial results for a new drug。",
        "grammar": "逗号同位语造成的主谓分割 + even after 引导让步状语从句 + in response to 因果状语",
        "translation": "诺和诺德是丹麦减肥药领域的先驱，即便 12 月因一款新药试验结果令人失望而股价大跌，它仍是欧洲市值最高的公司。",
        "tip": "考研常把\"股价下跌\"与\"仍是欧洲最有价值公司\"设成正反混淆干扰项：让步状语只表退让，不否定主句结论；同位语还常被拿来偷换公司身份。"
      },
      {
        "original": "On average the Nordic firms generated operating margins that were seven percentage points higher than the median of their peer set in 2023, with returns on invested capital five percentage points higher.",
        "structure": "主干：the Nordic firms generated operating margins；定语从句：that were seven percentage points higher than the median of their peer set（修饰 margins）；比较结构：数词 + percentage points higher than；with + 名词 + 形容词补语：with returns on invested capital five percentage points higher，作伴随状语。",
        "grammar": "定语从句 + 倍数 / 差值比较结构 + with 复合结构",
        "translation": "2023 年，北欧公司的平均营业利润率比同组企业的中位数高出 7 个百分点，投入资本回报率也高出 5 个百分点。",
        "tip": "数据细节题爱在 median（中位数）与 average（平均数）、percentage points 与 percent、以及两个不同指标（营业利润率 / 资本回报率）之间做偷换概念；务必逐项对齐。"
      },
      {
        "original": "\"Our smallness is a blessing in the sense that it makes the international outlook obligatory,\" says Mr Aarup-Andersen.",
        "structure": "引语主句：Our smallness is a blessing；状语从句（解释原因）：in the sense that it makes the international outlook obligatory，内含 make + 宾语 + 形容词宾补；主句倒装 / 引语后置：says Mr Aarup-Andersen。",
        "grammar": "in the sense that 引导原因 / 解释状语 + make 复合宾语 + 引语后置引起的倒装",
        "translation": "\"我们之小是一种幸事，因为它让国际视野成为必需\"，阿鲁普-安德森先生说。",
        "tip": "推理判断题常考\"小国→被迫国际化\"的因果链；干扰项把 blessing 曲解为\"资源优势\"（偷换概念）或推出\"小国必然成功\"（过度推理）。"
      },
      {
        "original": "Nordic entrepreneurs these days may find it less daunting to take risks knowing that, should they fail, they will have access to generous unemployment benefits and well-functioning public health-care and education systems.",
        "structure": "主干：Nordic entrepreneurs may find it less daunting to take risks，it 为形式宾语、真正宾语是不定式 to take risks、less daunting 为宾补；现在分词短语作原因状语：knowing that ...；宾语从句内插入倒装条件句：should they fail（= if they should fail），用逗号与从句主干分割；从句主干：they will have access to generous unemployment benefits and well-functioning ... systems。",
        "grammar": "形式宾语 it + 现在分词状语 + should 提前的虚拟 / 条件倒装 + 插入语分割结构",
        "translation": "如今的北欧创业者或许觉得冒险没那么可怕，因为他们知道，即便失败，也能享受丰厚的失业救济以及运转良好的公共医疗与教育体系。",
        "tip": "长难句翻译题与词义猜测题的高频句：should they fail 是条件倒装而非疑问；干扰项常把\"福利降低冒险成本\"正反混淆成\"福利使人不愿冒险\"，或把 knowing that 的因果方向倒置。"
      }
    ],
    "questions": [
      {
        "type": "细节题",
        "stem": "According to Paragraphs 1–2, which of the following is true of the Nordic countries?",
        "options": [
          "A. They account for about 13% of the world's GDP.",
          "B. Nordic firms now make up about the same share of the MSCI Europe as German firms.",
          "C. Novo Nordisk ceased to be Europe's most valuable firm after its shares slumped.",
          "D. The four countries account for 0.3% of the world's GDP and 1% of its population."
        ],
        "answer": "B",
        "evidence": "Today Nordic firms make up about 13% of the MSCI Europe, an index of the continent's most valuable companies, up from 10% five years ago. That is now about the same share as German firms.",
        "analysis": "定位句（P02）：MSCI 欧洲指数中北欧企业占比从 10% 升至 13%，\"about the same share as German firms\"。B 项为该句的同义改写（make up ≈ account for；about the same share ≈ roughly equal）。命题思路：把两处百分比（GDP 1% / 人口 0.3% / 指数占比 13%）混排，检验能否按指标一一对应，而非见到数字就选。",
        "thinking": "用 MSCI Europe 与 German firms 定位 P02 末两句，逐项核对\"指标名称 + 数值 + 主体\"三要素；A、D 都是把别处数字搬过来，C 则忽略 even after 的让步关系。识别同义替换：make up → account for，about the same share as → roughly equal to。",
        "difficulty": "中",
        "tip": "细节题先找题干专有名词与数字定位，再做同义替换比对；含多个百分比的段落最容易出\"数字搬家\"型偷换概念，正确项往往是原文的 paraphrase 而非原句照抄。",
        "wrongOptions": [
          {
            "option": "A",
            "reason": "把 P02 的指数占比 13% 错安到全球 GDP 上；原文是约 1% of the world's GDP",
            "trap": "偷换概念",
            "evidence": "The four largest Nordic countries account for about 1% of the world's GDP and 0.3% of its population."
          },
          {
            "option": "C",
            "reason": "even after its shares slumped 只表让步，主句明确\"仍是欧洲市值最高的公司\"，选项把让步说成否定结果",
            "trap": "正反混淆",
            "evidence": "Novo Nordisk ... is Europe's most valuable firm, even after its shares slumped in December."
          },
          {
            "option": "D",
            "reason": "把 1% 与 0.3% 两个指标对调，原文为 GDP 约 1%、人口约 0.3%",
            "trap": "偷换概念",
            "evidence": "account for about 1% of the world's GDP and 0.3% of its population."
          }
        ]
      },
      {
        "type": "推理判断题",
        "stem": "It can be inferred from Paragraphs 3–4 that the author regards the \"element of luck\" as ______.",
        "options": [
          "A. the primary explanation for the Nordic firms' outperformance",
          "B. a factor that does not fully account for the outperformance",
          "C. evidence that Nordic companies are no better than their rivals",
          "D. a reason to doubt the reliability of the comparison data"
        ],
        "answer": "B",
        "evidence": "There is also an element of luck to the Nordics' success. ... Even so, the outperformance of Nordic companies is striking. What explains it?",
        "analysis": "定位句（P04）：作者先承认\"有运气成分\"并给出自然资源例证，随即用 Even so 转折强调超额表现依然 striking，并以 What explains it? 引出后文四类解释。可见运气是\"部分原因、不足以完全解释\"，B 项贴合。命题思路：让步—转折结构考\"承认但不认同\"的分寸，正确项通常委婉、有保留。",
        "thinking": "锁定 P04 的 There is also 与 Even so，判断作者在该段的评价方向；把\"承认运气\"与\"仍需解释\"合起来推，而不是只取前半句。同时用 P03 的数据排除\"怀疑数据\"这一层。注意推理要停在原文证据可支撑的边界内。",
        "difficulty": "中偏难",
        "tip": "推理题看转折词（but / yet / even so）与段尾设问，答案必须能从原文推出但不能推过头；\"原文没说但听起来合理\"的选项多为过度推理，把让步内容当主结论则是正反混淆。",
        "wrongOptions": [
          {
            "option": "A",
            "reason": "把 an element of luck 扩大为首要原因，与 Even so ... striking. What explains it? 的追问相矛盾",
            "trap": "扩大范围",
            "evidence": "There is also an element of luck to the Nordics' success. ... Even so, the outperformance of Nordic companies is striking."
          },
          {
            "option": "C",
            "reason": "由\"存在运气成分\"推到\"北欧企业并不比对手强\"，超出原文证据；作者仍强调 outperformance 显著",
            "trap": "过度推理",
            "evidence": "Even so, the outperformance of Nordic companies is striking."
          },
          {
            "option": "D",
            "reason": "原文从未质疑比较数据可靠性，P03 还以该数据作为论证基础，属原文没有的信息",
            "trap": "无中生有",
            "evidence": "We compared the region's 20 most valuable listed companies with their main overseas rivals on a number of measures."
          }
        ]
      },
      {
        "type": "主旨态度题",
        "stem": "The author's attitude towards the success of Nordic firms is best described as ______.",
        "options": [
          "A. skeptical",
          "B. critical",
          "C. objective",
          "D. positive"
        ],
        "answer": "C",
        "evidence": "We compared the region's 20 most valuable listed companies with their main overseas rivals on a number of measures. ... Of course, not every Nordic business has been a success. ... What explains it?",
        "analysis": "全文以数据对比（P02–P03）、反例与运气（P04）和多因素归因（P05–P07）展开，既列出优势也主动列出失败案例与局限，属解释性、分析性报道，态度为 objective。命题思路：态度题用考研标准态度词，靠\"有没有褒贬评价词 / 是否两面呈现\"判断，不被 impressive、striking 等描述性形容词骗向 positive。",
        "thinking": "串读各段首句：现象 → 数据验证 → 反例与让步 → 逐条归因，判断作者在做\"解释\"而非\"赞扬或质疑\"；再抓 Of course, not every ... 这类自我修正，确认立场是平衡呈现。最后把四项标准态度词逐一比对排除。",
        "difficulty": "难",
        "tip": "态度题抓评价性形容词、副词与转折词，选项用 standard 态度词（positive / negative / critical / skeptical / objective / neutral）；数据密集的说明性文章多取 objective，出现反例不等于 critical，语气委婉也不等于 neutral。",
        "wrongOptions": [
          {
            "option": "A",
            "reason": "作者用数据主动论证超额表现并继续追问成因，并未怀疑其真实性",
            "trap": "正反混淆",
            "evidence": "In all four countries, listed non-financial firms have generated greater shareholder returns than the European average."
          },
          {
            "option": "B",
            "reason": "列举 Northvolt 破产只是让步中的反例，不是对北欧模式的批判",
            "trap": "偷换概念",
            "evidence": "Of course, not every Nordic business has been a success."
          },
          {
            "option": "D",
            "reason": "把 impressive、striking 等客观描述词误判为赞许立场，忽略作者同时呈现失败案例与运气因素",
            "trap": "过度推理",
            "evidence": "Yet they have produced an impressive list of corporate giants. ... There is also an element of luck."
          }
        ]
      },
      {
        "type": "词义猜测题",
        "stem": "The word \"daunting\" (Para. 7) is closest in meaning to ______.",
        "options": [
          "A. encouraging",
          "B. intimidating",
          "C. straightforward",
          "D. irrelevant"
        ],
        "answer": "B",
        "evidence": "Nordic entrepreneurs these days may find it less daunting to take risks knowing that, should they fail, they will have access to generous unemployment benefits and well-functioning public health-care and education systems.",
        "analysis": "定位句（P07）：find it less daunting to take risks 后接 knowing that, should they fail, they will have access to generous ... benefits，说明\"失败有兜底\"使冒险不再那么可怕，故 daunting ≈ intimidating（令人怯步的）。命题思路：词义猜测靠因果与条件逻辑（安全网 → 降低畏惧），不靠词汇量；干扰项刻意取同段基调词与反义褒义词。",
        "thinking": "把 daunting 放回原句，抓住 less ... to take risks 与 knowing that / should they fail 的条件—因果信号，判断该词描述\"冒险的心理成本\"；再反向代入四个选项，只有\"令人畏缩\"能让\"福利降低冒险门槛\"这句逻辑成立。",
        "difficulty": "中",
        "tip": "词义猜测看上下文并列、转折、因果与搭配宾语，用逻辑反推后代入验证；同段出现的熟词或情感基调词常被拿来当干扰项，褒贬反向词是正反混淆的典型设陷。",
        "wrongOptions": [
          {
            "option": "A",
            "reason": "与 less ... to take risks 的逻辑相反：福利兜底是\"减少畏惧\"而非\"受到鼓励\"，属褒义反向干扰",
            "trap": "正反混淆",
            "evidence": "may find it less daunting to take risks knowing that, should they fail, they will have access to ..."
          },
          {
            "option": "C",
            "reason": "把 thriving startup scene 的轻松基调迁移到该词，忽略 should they fail 所预设的风险语境",
            "trap": "无中生有",
            "evidence": "The Nordic fervour for technology is also visible in the region's thriving startup scene."
          },
          {
            "option": "D",
            "reason": "把\"福利使畏惧感降低\"曲解为\"风险无关紧要\"，属脱离搭配宾语的过度推断",
            "trap": "过度推理",
            "evidence": "they will have access to generous unemployment benefits and well-functioning public health-care and education systems."
          }
        ]
      }
    ]
  },
  {
    "id": "20250104-economist-tech-is-coming-to-washington-prepare-for-c03",
    "title": "Tech is coming to Washington. Prepare for a clash of cultures",
    "source": "The Economist",
    "author": "Kovid Goyal",
    "date": "2025-01-04",
    "topic": "待补充",
    "level": "待评级",
    "wordCount": 718,
    "sourceUrl": "",
    "category": "economist",
    "status": "draft",
    "bookId": "economist-2025-01-04",
    "chapterId": "C03",
    "draftNote": "导入草稿：必须人工校验原文，补全生词、长难句、短语、考研习题与翻译后才能上线使用。",
    "paragraphs": [
      {
        "id": "P01",
        "text": "Out of Trumpian chaos and contradiction, something good might just emerge",
        "translation": ""
      },
      {
        "id": "P02",
        "text": "Already things have turned nasty. Donald Trump has not even got to the White House, and his raucous court of advisers have rounded on each other. In recent days Elon Musk and other tech tycoons have traded insults with the MAGA crowd over highly skilled migration. What seems like a petty spat over visas is in fact a sign of a much deeper rift. For the first time, tech is coming to Washington—and its worldview is strikingly at odds with the MAGA movement. The ways in which these tensions are resolved, and who gains the upper hand, will profoundly affect America’s economy and its financial markets over the next four years.",
        "translation": ""
      },
      {
        "id": "P03",
        "text": "As in his first term, Mr Trump has assembled an economic-policy team with disparate, sometimes contradictory goals. The MAGA diehards, such as Stephen Miller, Mr Trump’s choice for deputy chief of staff, are anti-trade, anti-immigration and anti-regulation, and are supported by an energetic base. The Republican mainstreamers, such as Scott Bessent, Mr Trump’s pick for treasury secretary, and Kevin Hassett, the head of the National Economic Council, are primarily low-tax, small-government enthusiasts. This time, though, there is a new faction that makes the mix more volatile still: the tech bros from Silicon Valley.",
        "translation": ""
      },
      {
        "id": "P04",
        "text": "David Sacks, a venture capitalist, has been appointed Mr Trump’s crypto and artificial-intelligence tsar. He will hope to relax curbs on the crypto industry and, together with other arrivals from Silicon Valley, to loosen controls on AI to encourage faster progress. But the influence of the techies goes beyond tech policy. Mr Musk has been tasked with running the newly created Department of Government Efficiency ( DOGE ). Marc Andreessen, a renowned venture capitalist, says he has been spending about half his time at Mar-a-Lago as a “volunteer”. Scott Kupor, who worked for Mr Andreessen, will take charge of the Office of Personnel Management, which oversees public-sector hiring. Former employees of Palantir, the Thiel Foundation and Uber have been appointed to roles in the state and health departments and to the Pentagon, respectively. Once the revolving door between Wall Street and the Treasury spun so fast that Goldman Sachs was nicknamed “Government Sachs”. Mr Trump, by contrast, is trying to put the tech into technocracy.",
        "translation": ""
      },
      {
        "id": "P05",
        "text": "This is new for American politics. For years Washington was a place for tech bosses to avoid, unless summoned by Congress for a scolding. Now tech sees government as something to influence and disrupt. In theory this could bring benefits for America. Like the rest of Mr Trump’s team, the techies want to sharpen America’s economic and technological edge by cutting red tape and boosting innovation. Bringing in experts to advise on AI is a good idea, given its likely economic and strategic importance. And everyone knows that government could be made more efficient.",
        "translation": ""
      },
      {
        "id": "P06",
        "text": "Achieving all this in practice is another thing, though. One problem is that, when tech and MAGA say they are signed up to America First, they mean different things. Whereas the MAGA movement hopes to restore a vision of the past, including an impossible return to a manufacturing heyday, tech looks forward. It wants to accelerate progress and disrupt society, leaving the world for which MAGA yearns ever farther in the dust.",
        "translation": ""
      },
      {
        "id": "P07",
        "text": "These contrasting visions will translate into policy disputes. MAGA fears that immigrants take jobs that Americans should be doing; tech wants the best talent regardless of nationality. Tech has a libertarian bent that is suspicious of government; MAGA loathes corporate power. Both groups see China as a rival (apart from Mr Musk, for whom it is a place to make and sell cars). But whereas MAGA thinks that foreigners exploit trade to cheat America, tech has benefited from flows of talent, capital and custom. Even if tech is safe from a first round of tariffs on goods, an all-out trade war could ensnare the services it provides. Such contradictions and clashes will make it hard for the tech crew to achieve their goals.",
        "translation": ""
      },
      {
        "id": "P08",
        "text": "Mr Trump will make the backdrop more muddled still. Rather than resolving the tensions between his team and setting a clear direction, he is likely to act as an agent of chaos. He craves conflict and intrigue and will relish the power he holds over the various factions at his court.",
        "translation": ""
      }
    ],
    "words": [],
    "phrases": [],
    "sentences": [],
    "questions": [
      {
        "type": "细节题",
        "stem": "【待人工出题】按考研阅读命题思路填写 细节题 题干，题序顺原文段落顺序。",
        "options": [
          "A. 【待填】",
          "B. 【待填】",
          "C. 【待填】",
          "D. 【待填】"
        ],
        "answer": "",
        "evidence": "【待人工补录定位句原文】",
        "analysis": "【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。",
        "thinking": "用题干定位词锁定段落与句子，再逐词比对选项与定位句的同义替换。",
        "difficulty": "待评估",
        "tip": "细节题先找题干关键词，回原文定位后做同义替换比对；正确项常为原文 paraphrase。",
        "wrongOptions": []
      },
      {
        "type": "推理判断题",
        "stem": "【待人工出题】按考研阅读命题思路填写 推理判断题 题干，题序顺原文段落顺序。",
        "options": [
          "A. 【待填】",
          "B. 【待填】",
          "C. 【待填】",
          "D. 【待填】"
        ],
        "answer": "",
        "evidence": "【待人工补录定位句原文】",
        "analysis": "【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。",
        "thinking": "先确定对应段落范围，再看作者评价与转折，推出言外之意但停在证据可支撑的边界内。",
        "difficulty": "待评估",
        "tip": "推理题答案须能从原文推出但不能推过头；优先找转折词、评价性形容词与段尾结论句。",
        "wrongOptions": []
      },
      {
        "type": "主旨态度题",
        "stem": "【待人工出题】按考研阅读命题思路填写 主旨态度题 题干，题序顺原文段落顺序。",
        "options": [
          "A. 【待填】",
          "B. 【待填】",
          "C. 【待填】",
          "D. 【待填】"
        ],
        "answer": "",
        "evidence": "【待人工补录定位句原文】",
        "analysis": "【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。",
        "thinking": "串读各段首末句，归纳反复强调的对象与褒贬色彩，再与标准态度词逐一比对。",
        "difficulty": "待评估",
        "tip": "态度题抓评价性形容词与转折词，选项用考研标准态度词；委婉语气不等于 neutral。",
        "wrongOptions": []
      },
      {
        "type": "词义猜测题",
        "stem": "【待人工出题】按考研阅读命题思路填写 词义猜测题 题干，题序顺原文段落顺序。",
        "options": [
          "A. 【待填】",
          "B. 【待填】",
          "C. 【待填】",
          "D. 【待填】"
        ],
        "answer": "",
        "evidence": "【待人工补录定位句原文】",
        "analysis": "【待人工补录】正确项依据 + 原文定位句 + 命题思路总结。",
        "thinking": "把生词放回原句，找并列 / 对照 / 因果信号与搭配对象，用上下文反推词义。",
        "difficulty": "待评估",
        "tip": "词义猜测靠上下文并列 / 转折 / 因果与搭配宾语，不靠词汇量。",
        "wrongOptions": []
      }
    ]
  }
];
