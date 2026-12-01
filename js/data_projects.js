// Демо-сценарии проектов (вымышленные). Навык с «!» — критичный.
window.TM_PROJECTS = [
  {
    id: 'api', name: 'API и интеграция данных для оператора связи', domain: 'Интеграции и API',
    start: '2026-12-15', months: 4,
    slots: [
      { role: 'Системный аналитик', count: 1, load: 50, skills: 'REST API:4!, SQL:3, Системный анализ:4, BPMN:3' },
      { role: 'Backend-разработчик', count: 2, load: 80, skills: 'Java:4!, Spring:3, REST API:4, Kafka:3, SQL:3' },
      { role: 'Data Engineer', count: 1, load: 50, skills: 'ETL:4!, SQL:4, Kafka:3, Airflow:3' },
      { role: 'QA-инженер', count: 1, load: 50, skills: 'Тестирование:4!, Автотесты:3, REST API:3' }
    ]
  },
  {
    id: 'cloud', name: 'Миграция биллинга в облако', domain: 'Облачная миграция',
    start: '2027-01-15', months: 6,
    slots: [
      { role: 'Архитектор решений', count: 1, load: 40, skills: 'Архитектура:4!, Облака:4, BSS/OSS:3, Kubernetes:3' },
      { role: 'DevOps-инженер', count: 2, load: 80, skills: 'Kubernetes:4!, Docker:4, CI/CD:4, Облака:3' },
      { role: 'Бизнес-аналитик BSS', count: 1, load: 60, skills: 'Биллинг:4!, BSS/OSS:4, BPMN:3' },
      { role: 'Backend-разработчик', count: 1, load: 80, skills: 'Java:4!, Kafka:3, Docker:3' },
      { role: 'Менеджер проектов', count: 1, load: 50, skills: 'Управление проектами:4!, Риск-менеджмент:3, Коммуникации:4' }
    ]
  },
  {
    id: 'churn', name: 'ML-прогноз оттока абонентов', domain: 'Data/AI',
    start: '2026-12-08', months: 3,
    slots: [
      { role: 'Data Scientist', count: 1, load: 80, skills: 'ML:4!, Python:4!, Статистика:3' },
      { role: 'Data Engineer', count: 1, load: 60, skills: 'SQL:4!, ETL:4, Spark:3' },
      { role: 'Бизнес-аналитик BSS', count: 1, load: 40, skills: 'Телеком:3!, Биллинг:3' },
      { role: 'Frontend-разработчик', count: 1, load: 40, skills: 'JavaScript:4!, React:3' }
    ]
  }
];
