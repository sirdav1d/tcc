import { describe, expect, it } from "vitest";
import { DISC_DIRECTIVES, LEAD_COMPANY_NAMES, LEAD_FIRST_NAMES, LEAD_ROLES, LEAD_SURNAMES, LEVEL_ONE_BUYER_ROLES, LEVEL_ONE_CONSUMER_ROLES, LEVEL_ONE_DISC_DIRECTIVES, LEVEL_ONE_MOOD_DIRECTIVES, MOOD_DIRECTIVES } from "@/constants/personas";
import { PROFILE_AVATARS } from "@/constants/profile-avatars";
import { demoTenantConfig } from "@/constants/demo";
import { buildLeadIdentity, buildSimulationPersonaContext, leadAvatarIdForPersona } from "@/helpers/game/personas";
import { createPedagogyScenario, drawIcpSegment, drawPainPoint, needsLeadOpening } from "@/helpers/game/scenarios";
import type { DiSCProfile, GameLevelId, IcpCriteria } from "@/types/domain";

const SEED_COUNT = 200;
const ALL_DISC: DiSCProfile[] = ["D", "I", "S", "C"];
const seeds = Array.from({ length: SEED_COUNT }, (_, index) => `seed-${index}`);

function drawAll(
  levelId: GameLevelId,
  exclude?: { name?: string | null; disc?: string | null },
) {
  return seeds.map((seed) => buildLeadIdentity({ seed, levelId, exclude }));
}

function firstNameOf(name: string) {
  return name.split(" ")[0];
}

describe("leadAvatarIdForPersona", () => {
  it("selects a matching gender avatar and stays stable for the same persona", () => {
    const female = leadAvatarIdForPersona({ name: "Carolina Ribeiro", role: null });
    const male = leadAvatarIdForPersona({ name: "Bruno Ribeiro", role: "Diretor" });
    expect(PROFILE_AVATARS.find((avatar) => avatar.id === female)?.gender).toBe("female");
    expect(PROFILE_AVATARS.find((avatar) => avatar.id === male)?.gender).toBe("male");
    expect(leadAvatarIdForPersona({ name: "Carolina Ribeiro", role: null })).toBe(female);
    expect(leadAvatarIdForPersona({ name: "Carolina Ribeiro", role: "Diretora" })).toBe(female);
  });

  it("returns null when the first name is not in the known persona lists", () => {
    expect(leadAvatarIdForPersona({ name: "Alex Ribeiro", role: "Diretor" })).toBeNull();
  });
});

describe("buildLeadIdentity", () => {
  it("returns the same lead for the same seed and level", () => {
    for (const seed of seeds) {
      expect(buildLeadIdentity({ seed, levelId: 2 })).toEqual(
        buildLeadIdentity({ seed, levelId: 2 }),
      );
    }
  });

  it("composes a full name from the first name and surname lists", () => {
    for (const lead of drawAll(1)) {
      const [first, ...rest] = lead.name.split(" ");
      const allFirstNames = [...LEAD_FIRST_NAMES.female, ...LEAD_FIRST_NAMES.male];

      expect(allFirstNames).toContain(first);
      expect(LEAD_SURNAMES).toContain(rest.join(" "));
    }
  });

  it("never repeats the excluded first name or disc", () => {
    const leads = drawAll(3, { name: "Aline Barbosa", disc: "D" });

    for (const lead of leads) {
      expect(firstNameOf(lead.name)).not.toBe("Aline");
      expect(lead.disc).not.toBe("D");
    }
  });

  it("never repeats the portrait of the previous lead", () => {
    for (const name of ["Aline Barbosa", "Bruno Cardoso"]) {
      const portrait = leadAvatarIdForPersona({ name, role: null });
      expect(portrait).not.toBeNull();
      for (const lead of drawAll(2, { name })) expect(leadAvatarIdForPersona(lead)).not.toBe(portrait);
    }
  });

  it("matches the first name gender to the role gender", () => {
    const genderByTitle = new Map(LEAD_ROLES.map((role) => [role.title, role.gender]));

    for (const lead of drawAll(1)) {
      const gender = genderByTitle.get(lead.role);

      expect(gender).toBeDefined();
      expect(LEAD_FIRST_NAMES[gender!]).toContain(firstNameOf(lead.name));
    }
  });

  it("never draws an approver role on level 4", () => {
    const approverTitles = new Set(
      LEAD_ROLES.filter((role) => role.canApprove).map((role) => role.title),
    );

    for (const lead of drawAll(4)) {
      expect(approverTitles.has(lead.role)).toBe(false);
    }
  });

  it("still draws approver roles on the other levels", () => {
    const approverTitles = new Set(
      LEAD_ROLES.filter((role) => role.canApprove).map((role) => role.title),
    );
    const drawn = drawAll(1).filter((lead) => approverTitles.has(lead.role));

    expect(drawn.length).toBeGreaterThan(0);
  });

  it("draws all four disc profiles across seeds", () => {
    const profiles = new Set(drawAll(2).map((lead) => lead.disc));

    expect([...profiles].sort()).toEqual([...ALL_DISC].sort());
  });

  it("draws the DiSC, hidden constraint and exercise variant independently of the role", () => {
    const byRole = new Map<string, { discs: Set<string>; constraints: Set<string> }>();

    for (const seed of seeds) {
      const lead = buildLeadIdentity({ seed, levelId: 1 });
      const { persona } = buildSimulationPersonaContext({ seed, levelId: 1, phase: "boss", lead });
      const drawn = byRole.get(lead.role) ?? { discs: new Set(), constraints: new Set() };

      drawn.discs.add(lead.disc);
      drawn.constraints.add(persona.hiddenConstraint ?? "");
      byRole.set(lead.role, drawn);
    }

    expect(byRole.size).toBe(LEAD_ROLES.length);
    for (const drawn of byRole.values()) {
      expect(drawn.discs.size).toBeGreaterThan(1);
      expect(drawn.constraints.size).toBeGreaterThan(1);
    }
  });

  describe("ignores legacy or malformed exclusions", () => {
    it("excludes only the first token of a legacy full name and a valid disc", () => {
      const leads = drawAll(1, { name: "Helena Duarte", disc: "I" });
      const firstNames = new Set(leads.map((lead) => firstNameOf(lead.name)));
      const profiles = new Set(leads.map((lead) => lead.disc));

      expect(firstNames.has("Helena")).toBe(false);
      expect(firstNames.has("Duarte")).toBe(false);
      expect(firstNames.has("Aline")).toBe(true);
      expect(profiles.has("I")).toBe(false);
      expect([...profiles].sort()).toEqual(["C", "D", "S"]);
      expect(leads.some((lead) => lead.name.endsWith("Duarte"))).toBe(true);
    });

    it("excludes a first name without surname and ignores an unknown disc", () => {
      const leads = drawAll(1, { name: "Bruno", disc: "X" });
      const firstNames = new Set(leads.map((lead) => firstNameOf(lead.name)));
      const profiles = new Set(leads.map((lead) => lead.disc));

      expect(firstNames.has("Bruno")).toBe(false);
      expect(firstNames.has("André")).toBe(true);
      expect([...profiles].sort()).toEqual([...ALL_DISC].sort());
    });

    it("does not fail on empty or null values and excludes nothing", () => {
      expect(drawAll(1, { name: "", disc: null })).toEqual(drawAll(1));
      expect(drawAll(1, { name: null, disc: undefined })).toEqual(drawAll(1));
      expect(drawAll(1, {})).toEqual(drawAll(1));
    });
  });
});

describe("Level 1 ICP scenario", () => {
  const criteria = { segments: ["B2B" as const], size: { label: "pessoas em vendas", minimum: 10 }, redFlags: ["x y"] };
  const icpSeeds = Array.from({ length: 50 }, (_, index) => `icp-${index}`);
  const build = (seed: string, phase: "simulation" | "boss", icpCriteria: typeof criteria | { segments: ("B2B" | "B2C")[]; size: null; redFlags: string[] } | null, levelId: GameLevelId = 1) =>
    createPedagogyScenario({
      seed, levelId, phase, mismatch: phase === "boss", tenantConfig: { ...demoTenantConfig, icpCriteria },
      createdAt: "2026-09-07T12:00:00Z", contact: { name: "Ana Souza", role: "Gerente" },
    });

  it("makes the simulation lead meet every criterion", () => {
    for (const seed of icpSeeds) {
      const icp = build(seed, "simulation", criteria).icp!;
      expect(icp.failing).toBeNull();
      expect(icp.segment).toBe("B2B");
      expect(icp.size).toBeGreaterThanOrEqual(11);
      expect(icp.size).toBeLessThanOrEqual(20);
    }
  });

  it("makes the challenge lead fail exactly one criterion, covering all of them", () => {
    const seen = new Set<string | null>();
    for (const seed of icpSeeds) {
      const icp = build(seed, "boss", criteria).icp!;
      seen.add(icp.failing);
      expect(["segment", "size", "redFlag:0"]).toContain(icp.failing);
      if (icp.failing === "segment") expect(icp.segment).toBe("B2C");
      if (icp.failing === "size") expect(icp.size).toBe(5);
    }
    expect(seen.size).toBe(3);
  });

  it("has nothing to fail when the manager set no restrictive criteria", () => {
    for (const seed of icpSeeds) {
      const icp = build(seed, "boss", { segments: ["B2B", "B2C"], size: null, redFlags: [] }).icp!;
      expect(icp.failing).toBeNull();
      expect(icp.size).toBeNull();
    }
  });

  it("is deterministic and names the company only at Level 1 with criteria", () => {
    for (const seed of icpSeeds) {
      const first = build(seed, "boss", criteria);
      expect(build(seed, "boss", criteria)).toEqual(first);
      expect(LEAD_COMPANY_NAMES).toContain(first.identity.company.name);
    }
    expect(build("s", "boss", criteria, 2).identity.company.name).toBe("Empresa do exercício");
    const without = build("s", "boss", null);
    expect(without.icp).toBeUndefined();
  });
});

describe("Level 2 qualified lead", () => {
  const journeyIds = Array.from({ length: 20 }, (_, index) => `journey-${index}`);
  const painPoints = ["Editar vídeo", "Rodar jogos em alta resolução"];

  it("draws a different pain point for consecutive wins when the tenant has two or more", () => {
    for (const id of journeyIds) {
      const first = drawPainPoint({ journey: { id, consecutiveSimulationWins: 0 }, painPoints });
      const second = drawPainPoint({ journey: { id, consecutiveSimulationWins: 1 }, painPoints });
      expect(painPoints).toContain(first);
      expect(second).not.toBe(first);
    }
  });

  it("uses the only pain point when the tenant has one", () => {
    expect(drawPainPoint({ journey: { id: "journey-0", consecutiveSimulationWins: 3 }, painPoints: ["Editar vídeo"] })).toBe("Editar vídeo");
  });

  it("gives the Level 2 scenario the qualified segment, the drawn pain and a company name", () => {
    const scenario = createPedagogyScenario({ seed: "qualified-1", levelId: 2, phase: "simulation", tenantConfig: { ...demoTenantConfig, productPainPoints: painPoints },
      createdAt: "2026-12-23T12:00:00Z", contact: { name: "Ana Souza", role: "Gerente" }, qualifiedLead: { segment: "B2C", need: "Editar vídeo" } });
    expect(scenario.segment).toBe("B2C");
    expect(scenario.context.need).toBe("Editar vídeo");
    expect(LEAD_COMPANY_NAMES).toContain(scenario.identity.company.name);
  });
});

describe("Level 1 inbound lead", () => {
  const consumer: IcpCriteria = { segments: ["B2C"], size: null, redFlags: [] };
  const scenario = (seed: string, phase: "simulation" | "boss", icpCriteria: IcpCriteria, productPainPoints = ["Rodar jogos em alta resolução", "Editar vídeo"]) =>
    createPedagogyScenario({ seed, levelId: 1, phase, mismatch: phase === "boss", tenantConfig: { ...demoTenantConfig, productPainPoints, icpCriteria },
      createdAt: "2026-11-01T12:00:00Z", contact: { name: "Ana Souza", role: "Cliente" } });

  it("draws roles only from the given list", () => {
    for (const seed of seeds) {
      expect(LEVEL_ONE_CONSUMER_ROLES.map((role) => role.title)).toContain(buildLeadIdentity({ seed, levelId: 1, roles: LEVEL_ONE_CONSUMER_ROLES }).role);
      expect(LEVEL_ONE_BUYER_ROLES.map((role) => role.title)).toContain(buildLeadIdentity({ seed, levelId: 1, roles: LEVEL_ONE_BUYER_ROLES }).role);
    }
  });

  it("keeps the default roles when no list is given", () => {
    expect(buildLeadIdentity({ seed: "s", levelId: 2 })).toEqual(buildLeadIdentity({ seed: "s", levelId: 2, roles: undefined }));
    expect(LEAD_ROLES.map((role) => role.title)).toContain(buildLeadIdentity({ seed: "s", levelId: 2 }).role);
  });

  it("draws the same segment as the scenario facts, including a failing segment in the challenge", () => {
    const criteria = { segments: ["B2B" as const], size: { label: "pessoas", minimum: 10 }, redFlags: ["x y"] };
    for (const seed of seeds) for (const phase of ["simulation", "boss"] as const) {
      const tenantConfig = { ...demoTenantConfig, icpCriteria: criteria };
      expect(drawIcpSegment({ seed, mismatch: phase === "boss", tenantConfig })).toBe(scenario(seed, phase, criteria).icp!.segment);
    }
    expect(drawIcpSegment({ seed: "s", mismatch: false, tenantConfig: { icpCriteria: null } })).toBeNull();
  });

  it("draws a deterministic need from the pain points only at Level 1", () => {
    const first = scenario("need-1", "simulation", consumer);
    expect(["Rodar jogos em alta resolução", "Editar vídeo"]).toContain(first.context.need);
    expect(scenario("need-1", "simulation", consumer).context.need).toBe(first.context.need);
    expect(scenario("need-1", "simulation", consumer, []).context.need).toBeUndefined();
    expect(createPedagogyScenario({ seed: "need-1", levelId: 2, phase: "simulation", tenantConfig: demoTenantConfig,
      createdAt: "2026-11-01T12:00:00Z", contact: { name: "Ana", role: "Head" } }).context.need).toBeUndefined();
  });

  it("asks for an opening only on an active Level 1 attempt without messages", () => {
    const message = { id: "m", role: "assistant" as const, content: "Oi" };
    expect(needsLeadOpening({ levelId: 1, status: "active", messages: [] })).toBe(true);
    expect(needsLeadOpening({ levelId: 1, status: "active", messages: [message] })).toBe(false);
    expect(needsLeadOpening({ levelId: 1, status: "completed", messages: [] })).toBe(false);
    expect(needsLeadOpening({ levelId: 2, status: "active", messages: [] })).toBe(true);
    expect(needsLeadOpening({ levelId: 3, status: "active", messages: [] })).toBe(false);
  });

  it("speaks in a customer voice at Level 1 and keeps the sales directives on the other levels", () => {
    for (const disc of ALL_DISC) for (const phase of ["simulation", "boss"] as const) {
      const lead = { name: "Ana Souza", role: "Cliente", disc };
      const levelOne = buildSimulationPersonaContext({ seed: `voice-${disc}`, levelId: 1, phase, lead });
      expect(levelOne.behaviorDirectives).toContain(LEVEL_ONE_DISC_DIRECTIVES[disc]);
      expect(levelOne.behaviorDirectives).toContain(LEVEL_ONE_MOOD_DIRECTIVES[levelOne.persona.mood]);
      expect(levelOne.behaviorDirectives).not.toContain(DISC_DIRECTIVES[disc]);
      const levelThree = buildSimulationPersonaContext({ seed: `voice-${disc}`, levelId: 3, phase, lead });
      expect(levelThree.behaviorDirectives).toContain(DISC_DIRECTIVES[disc]);
      expect(levelThree.behaviorDirectives).toContain(MOOD_DIRECTIVES[levelThree.persona.mood]);
    }
  });

  it("speaks in a customer voice at Level 2 and stays curious in the simulation and the challenge", () => {
    for (let index = 0; index < 20; index += 1) {
      const seed = `diagnosis-voice-${index}`;
      const lead = buildLeadIdentity({ seed, levelId: 2 });
      for (const phase of ["simulation", "boss"] as const) {
        const context = buildSimulationPersonaContext({ seed, levelId: 2, phase, lead });
        expect(context.behaviorDirectives).toContain(LEVEL_ONE_DISC_DIRECTIVES[context.persona.disc]);
        expect(context.behaviorDirectives).not.toContain(DISC_DIRECTIVES[context.persona.disc]);
        expect(context.persona.mood).toBe("curioso");
      }
    }
  });
});
