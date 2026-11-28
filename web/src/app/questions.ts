/**
 * Curated questions for the loaded document (Python for Data Engineering roadmap).
 * Shared by the landing page quick links and the chat question grid.
 * The last one deliberately asks about something NOT in the document, to demo grounding.
 */
export type SampleQuestion = { id: string; category: string; text: string };

export const SAMPLE_QUESTIONS: SampleQuestion[] = [
  { id: 'areas', category: 'OVERVIEW', text: 'What are the six areas of the roadmap?' },
  { id: 'etl', category: 'TOOLS', text: 'Which tools are recommended for ETL and orchestration?' },
  { id: 'databases', category: 'DATABASES', text: 'Which Python libraries can I use to connect to databases?' },
  { id: 'beginner', category: 'GETTING STARTED', text: "I'm a complete beginner. Where should I start learning Python?" },
  { id: 'pyspark', category: 'BIG DATA', text: 'What resources does it suggest for learning PySpark?' },
  { id: 'kafka', category: 'GROUNDING TEST', text: 'What does the roadmap recommend for Apache Kafka?' },
];

/** sessionStorage key for the chat transcript (cleared by "Reset Session"). */
export const CHAT_STORAGE_KEY = 'tambua-chat-v1';
