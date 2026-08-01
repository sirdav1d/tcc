# Schema xAPI-SG do jogo

Versao atual: `xapi-sg-1.0`.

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
- `completed-level-zero`: SDR concluiu o Nivel 0 sem consumo de IA.
- `retained-patience`: resposta manteve ou recuperou paciencia do lead.
- `lost-patience`: resposta reduziu a paciencia do lead.
- `answered-superficially`: resposta falhou por pergunta rasa ou sem contexto.
- `applied-sales-technique`: SDR aplicou tecnica comercial reconhecida.
- `continued-simulation`: simulacao segue sem resultado final.
- `won-simulation`: SDR venceu a fase avaliada.
- `lost-simulation`: SDR perdeu a simulacao ou boss fight.
- `won-boss-fight`: SDR venceu uma boss fight.
- `completed-level`: SDR concluiu um nivel da trilha.
- `filled-crm-field`: SDR preencheu campo do CRM simulado.
- `cleared-crm-field`: SDR removeu informacao de campo do CRM simulado.
- `scheduled-closer-meeting`: SDR registrou agendamento para passagem ao closer.
- `detected-prompt-injection`: tentativa de prompt injection detectada.
- `recorded-ai-usage`: uso técnico de IA registrado para análise acadêmica.

## Exemplos por fluxo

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
- `actor.id` e `context.extensions.userId` precisam corresponder ao usuario
  autenticado quando a rota `/api/telemetry` for usada.
- `levelId` deve estar entre 0 e 5.
- `phase` deve ser `briefing`, `warmup`, `simulation` ou `boss`.
- `score.scaled`, quando existir, deve estar entre 0 e 1.
- Campos desconhecidos no topo da sentenca sao rejeitados.
- O schema deve ser versionado por `context.extensions.schemaVersion`.
