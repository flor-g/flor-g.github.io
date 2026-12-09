// Research (papers.html). The menus list these in the order written here (see
// `listedAsWritten` at the end). `modified` is shown above the document, not in
// the menu. `repo` (optional) is the paper's public code on GitHub; the menus
// show a GitHub icon linking to it. `parts` (optional) puts several documents
// under one entry, shown one under another in the viewer and listed in its
// table of contents.
export const papersDocuments = [
  {
    title: "Undergrad Thesis (Draft 2): Scalar Resolution under Local Computation: A Free-Energy Predictive-Coding Model of Implicature and Gradable Adjectives",
    shortTitle: "Undergrad thesis: Scalar resolution (Draft 2)",
    id: "thesis-draft2",
    type: "markdown",
    src: "materials/thesis/draft2.md",
    repo: "https://github.com/flor-g/pc_scalarResolution",
    modified: "2026-11-30",
  },
  {
    title: "Prosodic Focus in Speech Tokenization: Disentangling Prosody for Spoken Language Understanding (essay, draft 8)",
    shortTitle: "Prosodic focus in speech tokenization",
    id: "expressive-prosody",
    type: "markdown",
    src: "materials/papers/expressive-prosody.md",
    modified: "2026-11-09",
  },
  {
    title: "Geometric or Rank-Based? Evaluating Alternative Distance Metrics and Layer Mixing Methods in Incremental Alternative Sampling for Psycholinguistic Data (with Natasha Luo)",
    shortTitle: "Geometric or Rank-Based? Distance metrics in IAS",
    id: "ias-distance-metrics",
    type: "markdown",
    src: "materials/papers/ias-distance-metrics.md",
    repo: "https://github.com/flor-g/PLIN0072_project_IAS",
    modified: "2026-05-27",
  },
  {
    title: "Ergativity in Mandarin (dis)appearance clauses (CULC20 slides and paper)",
    shortTitle: "Ergativity in Mandarin (dis)appearance clauses",
    id: "1L1nAFS9wxpufbfw37Zks83JbdM_XBaGk6XVxG4SYO50",
    modified: "2026-04-26",
    parts: [
      {
        label: "Slides: High-Absolutive Syntax in Mandarin Existential Sentences (CULC20, Cornell University, April 2026)",
        id: "culc20-slides",
        type: "pdf",
        src: "materials/papers/CULC20.pdf",
      },
      {
        label: "Paper: Ergativity in Mandarin (dis)appearance clauses",
        id: "1L1nAFS9wxpufbfw37Zks83JbdM_XBaGk6XVxG4SYO50",
        type: "gdoc",
      },
    ],
  },
  {
    title: "Does verb-preposition dependence modulate sluicing acceptability in English, and its implications?",
    shortTitle: "Verb–preposition dependence in English sluicing",
    id: "1XJ74uSLC-F_iZ-gyMMiWRoaXrV18KZ3iRG-Fbo2jhG0",
    type: "gdoc",
    repo: "https://github.com/flor-g/VP-dependency-in-sluices",
    modified: "2025-12-07",
  },
  {
    title: "Review: The definite DP island in wh-questions and relative clauses",
    shortTitle: "Review: The definite DP island",
    id: "1RDmKZE2VVqdxT2PUA8vwbGUwc7NNb8nB3feQqPwCqNg",
    type: "gdoc",
    modified: "2026-03-02",
  },
  {
    title: "Review: Words Jump-Start Vision: A Label Advantage in Object Recognition",
    shortTitle: "Review: Words Jump-Start Vision",
    id: "1tuhHFsVKmIe4eM_2qW_gxG4b5-zmnYKG0IJtq8MErKE",
    type: "gdoc",
    modified: "2025-11-06",
  },
];

// The four entries that used to be Google Docs keep their Doc ids, so old
// writings.html?doc=… links still open them.
export const casualWritingDocuments = [
  {
    title: "The Need for a Scale",
    id: "language-reality",
    type: "markdown",
    src: "materials/thoughts/language-reality.md",
    modified: "2026-11-15",
  },
  {
    title: "On the Nature of Disability",
    id: "autonomy",
    type: "markdown",
    src: "materials/thoughts/autonomy.md",
    modified: "2026-11-14",
  },
  {
    title: "To Give the Illusion of Free Will",
    id: "free-will",
    type: "markdown",
    src: "materials/thoughts/free-will.md",
    modified: "2026-11-14",
  },
  {
    title: "Trees 树",
    id: "1QWREv_lyamYs3qNbkwL1WUkbdsF7mztK8QatJNmw-HI",
    type: "markdown",
    src: "materials/thoughts/trees.md",
  },
  {
    title: "A Mezzo-soprano's Notes",
    id: "1Wz3vyFizfSffXYu4nwGygKt4vMJpiGqKcxmt1JTbh-U",
    type: "markdown",
    src: "materials/thoughts/mezzo-soprano.md",
  },
  {
    title: "Maniacs You See Them",
    id: "1SEnEkJY8khJ9Eqna2n9wWXnHSbedEhEuK8Y1ev5thUQ",
    type: "markdown",
    src: "materials/thoughts/maniacs.md",
  },
  {
    title: "Four Poems in Classical Chinese 诗四首",
    id: "1Qgj9MisBwSL-reeSeubt3BSNhFonu-sloDsuPzfCrNU",
    type: "markdown",
    src: "materials/thoughts/four-poems.md",
  },
];

// Projects. Each one is a Markdown page in materials/projects/, shown in projects.html
// like a paper; `repo` adds the GitHub icon to its menu entry.
export const projectDocuments = [
  {
    title: "flor-g.github.io: this website",
    shortTitle: "This website",
    id: "website",
    type: "markdown",
    src: "materials/projects/website.md",
    repo: "https://github.com/flor-g/flor-g.github.io",
    modified: "2026-12-08",
  },
  {
    title: "coursework_sync: all my coursework in one place",
    shortTitle: "coursework_sync",
    id: "coursework-sync",
    type: "markdown",
    src: "materials/projects/coursework-sync.md",
    repo: "https://github.com/flor-g/coursework_sync",
    modified: "2026-11-13",
  },
  {
    title: "Circustreams Studio: mending broken ceramics",
    shortTitle: "Circustreams Studio",
    id: "circustreams",
    type: "markdown",
    src: "materials/projects/circustreams.md",
    modified: "2025-11-08",
  },
];

export const galleryItems = [
  {
    title: "All Being Returns",
    id: "1zI6Eoz0OHhpAf_-9y02CYp_vH0O9SkJg",
    type: "drive-file",
    description: " This is the first character of the phrase 南無阿彌陀佛 (May all return to Amitābha). Wall of Lingfeng temple(靈峰寺)",
    transcription: "南",
  },
  {
    title: "Anji_1",
    id: "136V_imvCUuwIbIFo5-CHsufLbi2HzSAq",
    type: "drive-file",
    description: "Inside Lingfeng temple(靈峰寺)",
    transcription: "/",
  },
  {
    title: "Anji_2",
    id: "1YNOtOHJn_9Vc3m3sH_EPZjjNCkhRrdRm",
    type: "drive-file",
    description: "peaceful(an/安) and pleasant(ji/吉). Lingfeng temple(靈峰寺).",
    transcription: "安且吉兮",
  },
  {
    title: "Beijing_2",
    id: "1Y5UHiarCOl9QgpaI007B2s7S1c83qHL3",
    type: "drive-file",
    description: "",
    transcription: "彩灯高照平安[] 春日祥和幸福年",
  },
  {
    title: "Beijing_1",
    id: "1Aw7vM9sWiwESIP5EbBh3xhcaigRs41km",
    type: "drive-file",
    description: "",
    transcription: "家庭装（修）刮腻子刷漆，水电  室内打阁楼定做  定做断桥铝门窗，做  贴墙地砖，先施工后[]款  电话",
  },
  {
    title: "Beijing_3",
    id: "1o4lYu0iQZm1xihZ4ysaFr2MMAMDoyXbz",
    type: "drive-file",
    description: "Grand morning market.",
    transcription: "大早市",
  },
  {
    title: "Hangzhou_1",
    id: "1OUb-D_88QU_b-VeTSwS30c2S2Dkaw0xV",
    type: "drive-file",
    description: "Pleasantly established on the 25th year of Republican era  堇阝county's youth Chen Mao Sheng [] Xiang Bin renovated.",
    transcription: "民國二十五年五月[]吉立  堇阝县弟子陈茂生[]子祥斌重修",
  },
];

export const soundGalleryItems = [
  {
    title: "Metamorphoses1",
    embedUrl:
      "https://www.youtube-nocookie.com/embed/M3LbR33WUjA?rel=0&modestbranding=1",
  },
  {
    title: "Metamorphoses2",
    embedUrl:
      "https://www.youtube-nocookie.com/embed/ok95zISa10s?rel=0&modestbranding=1",
  },
  {
    title: "BachPrelude1",
    embedUrl:
      "https://www.youtube-nocookie.com/embed/v2etCKVbJ3k?rel=0&modestbranding=1",
  },
];

// Lists whose menus keep the order written above. The others list the newest
// `modified` first, undated entries last.
export const listedAsWritten = ['papersDocuments'];
