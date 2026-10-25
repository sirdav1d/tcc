import { describe, expect, it } from "vitest";
import { createXapiStatement, validateXapiStatement } from "@/lib/telemetry/xapi";

describe("xAPI-SG telemetry", () => {
  const allowedVerbIds = [
    "recorded-ai-usage",
    "detected-prompt-injection",
    "time-expired",
    "answered-superficially",
    "applied-sales-technique",
    "lost-simulation",
    "continued-simulation",
    "won-boss-fight",
    "won-simulation",
    "completed-level",
    "filled-crm-field",
    "cleared-crm-field",
    "scheduled-closer-meeting",
    "answered-flashcard",
    "completed-level-zero",
  ];

  function validStatement() {
    return createXapiStatement({
      tenantId: "tenant-demo",
      userId: "user-demo",
      sessionId: "session-demo",
      actorName: "SDR Demo",
      verbId: "evaluated-turn",
      verbDisplay: "avaliou turno",
      objectId: "level-1",
      objectName: "Nivel 1",
      levelId: 1,
      phase: "simulation",
      score: 0.82,
    });
  }

  it("accepts actor-verb-object statements with tenant context", () => {
    const statement = validStatement();

    expect(validateXapiStatement(statement).success).toBe(true);
    expect(statement.context.extensions.schemaVersion).toBe("xapi-sg-1.0");
  });

  it("accepts every verb in the minimum game taxonomy", () => {
    for (const verbId of allowedVerbIds) {
      const statement = {
        ...validStatement(),
        verb: { id: verbId, display: verbId.replaceAll("-", " ") },
      };

      expect(validateXapiStatement(statement).success).toBe(true);
    }
  });

  it("accepts the time-expired verb and rejects patience verbs", () => {
    const withVerb = (id: string) => ({ ...validStatement(), verb: { id, display: id } });

    expect(validateXapiStatement(withVerb("time-expired")).success).toBe(true);
    expect(validateXapiStatement(withVerb("retained-patience")).success).toBe(false);
    expect(validateXapiStatement(withVerb("lost-patience")).success).toBe(false);
  });

  it("rejects loose telemetry without required xAPI fields", () => {
    expect(validateXapiStatement({ event: "won" }).success).toBe(false);
  });

  it("rejects otherwise valid telemetry with loose top-level fields", () => {
    expect(validateXapiStatement({ ...validStatement(), event: "won" }).success).toBe(false);
  });

  it("rejects verbs outside the minimum game taxonomy", () => {
    const statement = {
      ...validStatement(),
      verb: { id: "downloaded-report", display: "baixou relatorio" },
    };

    expect(validateXapiStatement(statement).success).toBe(false);
  });

  it("rejects levels outside the playable range", () => {
    const statement = validStatement();

    expect(
      validateXapiStatement({
        ...statement,
        context: {
          extensions: {
            ...statement.context.extensions,
            levelId: 6,
          },
        },
      }).success
    ).toBe(false);
  });

  it("rejects phases outside the pedagogical game loop", () => {
    const statement = validStatement();

    expect(
      validateXapiStatement({
        ...statement,
        context: {
          extensions: {
            ...statement.context.extensions,
            phase: "debrief",
          },
        },
      }).success
    ).toBe(false);
  });

  it("rejects empty tenant context", () => {
    const statement = validStatement();

    expect(
      validateXapiStatement({
        ...statement,
        context: {
          extensions: {
            ...statement.context.extensions,
            tenantId: "",
          },
        },
      }).success
    ).toBe(false);
  });

  it("rejects scaled scores outside the xAPI range", () => {
    const statement = {
      ...validStatement(),
      result: { score: { scaled: 1.2 } },
    };

    expect(validateXapiStatement(statement).success).toBe(false);
  });

  it("represents CRM field completion without storing the raw field value", () => {
    const statement = createXapiStatement({
      tenantId: "tenant-demo",
      userId: "user-demo",
      sessionId: "550e8400-e29b-41d4-a716-446655440000",
      actorName: "SDR Demo",
      verbId: "filled-crm-field",
      verbDisplay: "preencheu campo CRM",
      objectId: "crm-field-authority",
      objectName: "Campo CRM: Autoridade",
      levelId: 4,
      phase: "simulation",
      success: true,
      score: 1,
      extensions: {
        field: "authority",
        fieldLabel: "Autoridade",
        required: true,
        completed: true,
        valueLength: 18,
        rawValueStoredInTelemetry: false,
      },
    });

    expect(validateXapiStatement(statement).success).toBe(true);
    expect(statement.result?.extensions).not.toHaveProperty("value");
    expect(statement.result?.extensions).not.toHaveProperty("rawValue");
  });
});
