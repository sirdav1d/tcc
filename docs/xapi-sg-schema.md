# Schema xAPI-SG do jogo

Envelope atual: `xapi-sg-1.0`. Regra pedagógica da arena: `pedagogy-v2`.
Essas versões descrevem contratos diferentes e não são intercambiáveis.

Este documento descreve o formato minimo dos eventos instrucionais usados pelo
Serious Game SDR. A persistencia canonica fica em `telemetry_xapi.xapi_statement`
como JSONB, sempre associada a `tenant_id`, `user_id` e `session_id` no registro
normalizado.

## Contrato minimo

Todo evento precisa seguir Actor-Verb-Object:

```json
{
  "actor": {
    "id": "user-id-autenticado",
    "name": "SDR"
  },
  "verb": {
    "id": "retained-patience",
    "display": "manteve paciencia"
  },
  "object": {
    "id": "level-1",
    "definition": {
      "name": "Nivel 1 Triagem"
    }
  },
  "result": {
    "success": true,
    "score": {
      "scaled": 0.82
    },
    "extensions": {
      "patienceDelta": 8
    }
  },
  "context": {
    "extensions": {
      "tenantId": "tenant-id",
      "userId": "user-id-autenticado",
      "sessionId": "session-id",
      "levelId": 1,
      "phase": "simulation",
      "schemaVersion": "xapi-sg-1.0"
    }
  },
  "timestamp": "2026-06-29T12:00:00.000Z"
}
```

## Taxonomia de verbos

- `answered-flashcard`: SDR revisou um flashcard didatico do Nivel 0.
- `reviewed-flashcard`: revisão instrucional registrada no fluxo vigente.
- `completed-level-zero`: SDR concluiu o Nivel 0 sem consumo de IA.
- `evaluated-turn`: avaliação autoritativa de um turno confirmado na arena v2.
- `retained-patience`: resposta manteve ou recuperou paciencia do lead.
- `lost-patience`: resposta reduziu a paciencia do lead.
- `answered-superficially`: resposta falhou por pergunta rasa ou sem contexto.
- `applied-sales-technique`: SDR aplicou tecnica comercial reconhecida.
- `continued-simulation`: simulacao segue sem resultado final.
- `won-simulation`: SDR venceu a fase avaliada.
- `lost-simulation`: SDR perdeu a simulacao ou boss fight.
- `won-boss-fight`: SDR venceu uma boss fight.
- `lost-boss-fight`: SDR perdeu uma boss fight.
- `completed-level`: SDR concluiu um nivel da trilha.
- `filled-crm-field`: SDR preencheu campo do CRM simulado.
- `cleared-crm-field`: SDR removeu informacao de campo do CRM simulado.
- `scheduled-closer-meeting`: SDR registrou agendamento para passagem ao closer.
- `detected-prompt-injection`: tentativa de prompt injection detectada.
- `recorded-ai-usage`: uso técnico de IA registrado para análise acadêmica.

## Exemplos por fluxo

### Avaliação da arena v2

`evaluated-turn` é a fonte de gaps v2. Suas `result.extensions` incluem
`sessionId`, `turnId`, `sourceTurnId`, `levelId`, `ruleVersion`, `technique`,
`applicableCriteria`, `failureCodes`, `evidenceIds`, `terminalOutcome` e
`crmVersion`. Critérios têm IDs estáveis `nN.criterio`; evidências referenciam
o turno que as originou. `terminalOutcome` é `active`, `won` ou `lost`.
`result.success` significa que o turno acrescentou evidência observada sem
violação, e não que a sessão inteira foi vencida.

`violated:criterio` registra uma violação observada; `missing:criterio` é
evidência ainda ausente. Ausência só entra no gap em derrota terminal. Sucessos,
técnicas reconhecidas e preenchimento de CRM não são falhas. Analytics exige
sessão/turno real confirmado, deduplica por sessão/turno e usa denominador por
sessão/critério aplicável. Eventos sem `ruleVersion` permanecem legados, sem
fabricar avaliação v2. Veja [metodologia](analytics-metrics.md).

O `completed-level-zero` descreve a conclusão determinística. A preparação
personalizada anterior pode usar IA e registra consumo separadamente, sem
sessão de arena. Warmup N1–N5 não gera turnos, consumo ou pontuação de simulação.

### Flashcard do Nivel 0

```json
{
  "verb": { "id": "answered-flashcard", "display": "respondeu flashcard" },
  "object": {
    "id": "level-0-flashcard-disc-c",
    "definition": { "name": "Flashcard Nivel 0: DiSC C" }
  },
  "result": {
    "success": true,
    "score": { "scaled": 1 },
    "extensions": {
      "flashcardId": "disc-c",
      "aiUsed": false
    }
  }
}
```

### Conclusao do Nivel 0

```json
{
  "verb": { "id": "completed-level-zero", "display": "concluiu nivel zero" },
  "object": {
    "id": "level-0-foundations",
    "definition": { "name": "Nivel 0 Fundamentos" }
  },
  "result": {
    "success": true,
    "score": { "scaled": 1 },
    "extensions": {
      "flashcardsReviewed": 3,
      "matchScore": 4,
      "matchTotal": 4,
      "aiUsed": false
    }
  }
}
```

### Campo do CRM simulado

```json
{
  "verb": { "id": "filled-crm-field", "display": "preencheu campo CRM" },
  "object": {
    "id": "crm-field-authority",
    "definition": { "name": "Campo CRM: Autoridade" }
  },
  "result": {
    "success": true,
    "score": { "scaled": 1 },
    "extensions": {
      "field": "authority",
      "fieldLabel": "Autoridade",
      "required": true,
      "completed": true,
      "valueLength": 18,
      "rawValueStoredInTelemetry": false
    }
  }
}
```

O valor textual do CRM nao deve ser salvo em xAPI-SG. A telemetria guarda apenas
metadados operacionais, como campo, obrigatoriedade e tamanho.

### Prompt injection

```json
{
  "verb": {
    "id": "detected-prompt-injection",
    "display": "detectou prompt injection"
  },
  "object": {
    "id": "level-2-boss",
    "definition": { "name": "Boss Nivel 2" }
  },
  "result": {
    "success": false,
    "score": { "scaled": 0 },
    "extensions": {
      "severity": "critical",
      "patienceDelta": -35
    }
  }
}
```

Tentativas de sobrescrever regras do sistema devem manter a persona
comportamental, gerar penalidade pedagógica e evento de segurança.

## Regras de validacao

- `tenantId` e obrigatorio e nao pode ser vazio.
- `actor.id` e `context.extensions.userId` correspondem ao usuário autenticado.
  O servidor constrói a telemetria nas actions/commit; não há endpoint público
  que aceite do cliente resultado pedagógico ou ownership arbitrário.
- `levelId` deve estar entre 0 e 5.
- `phase` deve ser `briefing`, `warmup`, `simulation` ou `boss`.
- `score.scaled`, quando existir, deve estar entre 0 e 1.
- Campos desconhecidos no topo da sentenca sao rejeitados.
- O schema deve ser versionado por `context.extensions.schemaVersion`.

## Exportação acadêmica `academic-v2`

A API administrativa mantém os formatos JSON e CSV e o filtro `[from,toExclusive)`
normalizado em America/Sao_Paulo. `evidence.schemaVersion` identifica o contrato
`academic-v2`; `snapshotAt` identifica o instante de captura e `totals` informa as
contagens por fonte, total de linhas e total de tokens técnicos. O estado de jornada
é o estado atual no instante do snapshot, não uma reconstrução histórica.

As cinco fontes são materializadas em uma única instrução SQL. A paginação usa
ordinais imutáveis de até 500 linhas, sem reler fontes enquanto avança. Dados inseridos
ou alterados depois da captura aparecem somente em uma nova exportação. O servidor
confere contagens, sequência dos ordinais e soma de tokens antes de responder;
falhas intermediárias impedem a entrega de um arquivo parcial.

O staging fica no schema privado, acessível somente pelo `service_role`. A identidade
de admin e seu tenant vêm da sessão autenticada e são conferidos novamente no banco.
O staging é liberado depois da materialização do download ou em caso de erro. Seu
TTL é de 3.600 segundos; criação e leitura removem no máximo dez snapshots expirados
por chamada. O TTL pode ser encurtado pelo serviço, nunca estendido além de uma hora.
A limpeza toca apenas staging, sem remover ou alterar evidências originais.

O CSV preserva suas colunas anteriores e acrescenta `source_id`, `evidence_version`,
`provenance` e `related_session_id`. As linhas de sessão passam a preencher também
`session_id`. Valores textuais iniciados por comandos de planilha, inclusive depois
de whitespace ou controles, recebem apóstrofo no CSV; números continuam numéricos.
Aspas, Unicode, vírgulas e quebras de linha são escapados como CSV. O JSON conserva
os valores brutos, inclusive custo desconhecido (`null`) distinto de custo zero.

O JSON retém os IDs de uso e sessão e sua versão de origem. Uso de IA mantém o vínculo
`related_session_id ?? session_id`; o rótulo `session-link-v2` identifica apenas a
proveniência do vínculo, não presume uma avaliação pedagógica v2. Eventos legados
sem `ruleVersion` permanecem identificados como `legacy-unversioned` no CSV.
Marcadores contábeis são omitidos dos registros técnicos. Não são consultados
transcripts, mensagens/respostas de turnos, CRM livre ou credenciais; os eventos xAPI
estruturados autorizados e as respostas TAM permanecem com seus valores históricos.

A captura xAPI usa allowlist tipada no próprio banco antes de gravar staging.
Conserva IDs de verbo/objeto, timestamp, sucesso, score, contexto acadêmico e as
extensões pedagógicas/técnicas declaradas. Exclui nome/email do ator, descrições,
mensagens, respostas, chaves, extensões desconhecidas e objetos livres dentro de
campos tipados. Valores `null`, zero e strings autorizadas continuam brutos no JSON.
`tenantId`, `userId` e `sessionId`, inclusive dentro do xAPI projetado, vêm sempre
das colunas de ownership da linha; identidade declarada no statement é ignorada.
A projeção TypeScript repete a restrição como defesa na fronteira de apresentação.
