// The résumé. tools/build-text-index.mjs writes it into index.html (the Résumé
// section) and into index.txt; edit it here, then run the build script.
//
// Text may hold links as [label](address); addresses starting with http open in
// a new tab. Each section has `entries`, `items` (a plain list) or `skills`
// ([label, text] pairs). An entry: `name` (linked to `link` if given), `unit`
// (the department, after a comma), `where`, `role`, `when`, `bullets`.
export const resume = {
  name: 'Sicong (Flora) Gu',
  contact: '[sg4757@columbia.edu](mailto:sg4757@columbia.edu) | [github.com/flor-g](https://github.com/flor-g)',
  summary: 'Columbia computer science student and linguist with experience in prompt design, multi-agent LLM workflows, and transformer models.',
  sections: [
    {
      title: 'Education',
      entries: [
        {
          name: 'Columbia University',
          unit: 'Fu Foundation School of Engineering and Applied Science',
          where: 'New York City, NY, USA',
          role: 'MS in Computer Science, expected completion June 2028',
          when: 'May 2026 - Present',
        },
        {
          name: 'University College London',
          unit: 'Faculty of Brain Sciences, Dept. of Linguistics',
          where: 'London, UK',
          role: 'BA Linguistics (Hons)',
          when: 'September 2023 - 2026',
          bullets: [
            'Thesis: “[Scalar Resolution under Local Computation: A Free-Energy Predictive-Coding Model of Implicature and Gradable Adjectives](papers.html?doc=thesis-draft2).” Supervisor: Prof. Yasutada Sudo. Submitted September 2026; awaiting grade.',
            'Relevant coursework: Computational and Neural Linguistics; Formal Semantics; Generative Syntax; Discrete Mathematics.',
          ],
        },
      ],
    },
    {
      title: 'Research and technical experience',
      entries: [
        {
          name: 'Modelling Scalar Inference through Predictive Coding',
          link: 'papers.html?doc=thesis-draft2',
          where: 'Dept. of Linguistics, UCL, London, UK',
          role: 'Undergraduate Thesis Researcher | Supervisor: Prof. Yasutada Sudo',
          when: '2025-2026',
          bullets: [
            'Built a custom PyTorch simulation with numerical quadrature, gradient-based inference, and closed-form stationary solutions.',
            'Established convergence and stability properties, and validated the implementation with 15 specification checks, including fixed-point identities, finite-difference gradients, Hessian analysis, grid refinement, and independent numerical verification.',
            'Evaluated the model against published gradable-adjective judgment data from Xiang et al. (2022), obtaining R² = 0.993 for the maximum-adjective class while identifying and analyzing systematic misfit in the minimum-adjective class.',
            'Demonstrated that the implemented architecture can produce scalar-implicature and endpoint-oriented interpretation patterns without explicit within-trial competition among alternative utterances, subject to stated model assumptions and boundary conditions.',
          ],
        },
        {
          name: 'Transformer Representations and Psycholinguistic Prediction',
          link: 'papers.html?doc=ias-distance-metrics',
          where: 'Dept. of Linguistics, UCL, London, UK',
          role: 'Computational linguistics research project | Coauthor: Natasha Luo | Supervisor: Prof. Mario Giulianelli',
          when: '2026',
          bullets: [
            'Tested five distance metrics across 13 GPT-2 Small layers to predict reading times and N400/P600 via incremental alternative sampling.',
            'Wrote zsh/Bash scripts to automate local GPT-2 inference and representation extraction with PyTorch’s Apple Metal (MPS) backend; compared models through regression analyses in R, using change in adjusted R² beyond control variables.',
            'Found that Spearman rank distance most consistently improved reading-time prediction; output-level mixing improved mean model fit over embedding-level mixing, although the strongest single-layer model remained best overall.',
            'Presented at ULAB XVI, York, April 2026; forthcoming in the ULAB 2026 proceedings. Code: [github.com/flor-g/PLIN0072_project_IAS](https://github.com/flor-g/PLIN0072_project_IAS)',
          ],
        },
        {
          name: 'Guangdong Laboratory of Artificial Intelligence and Digital Economy',
          where: 'Shenzhen, China',
          role: 'SWE Intern',
          when: 'July 2025 - September 2025',
          bullets: [
            'Redesigned a real-time clinical documentation assistant from a single-agent system into a multi-agent LLM workflow, with agents for transcript disambiguation, case drafting, and clinical review, and designed and optimized each agent’s prompts and responsibilities.',
            'Refined prompts and edit-alignment constraints to reduce unsupported or reintroduced content across repeated updates.',
            'Implemented regex-based tracking of clinician edits across turns and a conditional final-step agent that preserves detected edits.',
            'Built a FastAPI microservice with Pydantic schemas, JSON and server-sent event streaming, and a Qwen-14B inference endpoint.',
            'Contributed the workflow to a clinical documentation system deployed at HKU-Shenzhen Hospital, with deployment led by others.',
          ],
        },
        {
          name: 'Department of Linguistics, University College London',
          where: 'London, UK',
          role: 'Research Apprentice | PI: Prof. Klaus Abels',
          when: 'September 2024 - January 2025',
          bullets: [
            'Built an object-oriented Python stimulus compiler automating syntactic variants and wh-phrases for a [4 x 2 x 2 sluicing design](papers.html?doc=1XJ74uSLC-F_iZ-gyMMiWRoaXrV18KZ3iRG-Fbo2jhG0).',
            'Curated stimuli, ran British National Corpus controls, and specified a mixed-effects analysis plan; ended before participant recruitment.',
          ],
        },
      ],
    },
    {
      title: 'Selected conference presentations',
      items: [
        'Gu, S. “Another Way to Wonky Worlds: Prior Precision Learning in Scalar Inference via the Free-Energy Principle.” SLUgS, University of California, Berkeley, April 2026.',
        'Gu, S. “[High-Absolutive Syntax in Mandarin Existential Sentences](papers.html?doc=culc20-slides).” CULC20, Cornell University, April 2026.',
      ],
    },
    {
      title: 'Teaching and mentoring',
      entries: [
        {
          name: 'Circustreams Studio Ltd.',
          link: 'projects.html?doc=circustreams',
          where: 'London, UK',
          role: 'Cofounder and Course Instructor',
          when: 'September 2024 - Present',
          bullets: [
            'Designed, marketed, and taught two five-session introductory kintsugi courses that generated GBP 2,500 in pre-tax revenue.',
          ],
        },
        {
          name: 'Resources for Autism',
          where: 'London, UK',
          role: 'Volunteer Mentor',
          when: 'September 2024 - March 2025',
          bullets: [
            'Provided weekly one-on-one mentorship to a neurodivergent adult facing long-term unemployment.',
          ],
        },
      ],
    },
    {
      title: 'Technical skills',
      skills: [
        [
          'Prompting and LLM tools:',
          'Prompt engineering, multi-agent orchestration, JSON prompt templates, Hugging Face Transformers',
        ],
        [
          'Programming:',
          'Python, R, Java, JavaScript, Bash/zsh, HTML/CSS; C and Unix systems programming (in progress)',
        ],
        [
          'ML and evaluation:',
          'PyTorch, NumPy, Pandas, SciPy, Matplotlib, NLTK; mixed-effects regression, sensitivity analysis, experimental design',
        ],
        [
          'Software and APIs:',
          'FastAPI, Pydantic, OpenAI-compatible APIs, server-sent event streaming, requests/httpx, Git, LaTeX, Gorilla',
        ],
        [
          'Languages:',
          'English, Mandarin, Latin, Classical Greek, Classical Chinese',
        ],
      ],
    },
  ],
};
