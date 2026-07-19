// MK PF2e Exploration Activities
// Foundry VTT v13 / Pathfinder 2e 7.12.x

const MODULE_ID = "mk-pf2e-exploration-activities";
const MODULE_VERSION = "0.1.0";
const EFFECT_PREFIX = "Exploration Activity";
const GREEN_HEX = "45d86f";
const REMOTE_ICON_BASE = `https://game-icons.net/icons/${GREEN_HEX}/transparent/1x1`;
const LOCAL_FALLBACK_ICON = `modules/${MODULE_ID}/icons/exploration-generic.svg`;
const ICON_LOAD_TIMEOUT_MS = 1500;

/**
 * Core PF2e exploration activities currently shipped in the v13-compatible
 * PF2e system line. Unknown or module-added exploration activities receive
 * the local generic Game-icons.net magnifying-glass icon.
 */
const ACTIVITY_ICONS = Object.freeze({
  "avoid-notice": ["lorc", "hood"],
  "compose-missive": ["lorc", "quill-ink"],
  "defend": ["delapouite", "viking-shield"],
  "detect-magic": ["lorc", "crystal-ball"],
  "follow-the-expert": ["lorc", "dozen"],
  "hustle": ["lorc", "run"],
  "investigate": ["lorc", "magnifying-glass"],
  "refocus": ["lorc", "meditation"],
  "repeat-a-spell": ["lorc", "magic-swirl"],
  "research": ["lorc", "open-book"],
  "scout": ["delapouite", "binoculars"],
  "search": ["lorc", "magnifying-glass"],
  "sustain-an-effect": ["lorc", "orbital"]
});

const iconAvailability = new Map();

function log(...args) {
  console.log(`${MODULE_ID} | v${MODULE_VERSION} |`, ...args);
}

function warn(...args) {
  console.warn(`${MODULE_ID} | v${MODULE_VERSION} |`, ...args);
}

function slugify(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function getActivitySlug(item) {
  return item?.slug
    || item?.system?.slug
    || slugify(item?.name);
}

function isExplorationAction(item) {
  if (!item || item.documentName !== "Item" || item.type !== "action") return false;

  const traits = item.system?.traits?.value;
  return Array.isArray(traits)
    ? traits.includes("exploration")
    : traits instanceof Set
      ? traits.has("exploration")
      : false;
}

function buildRemoteIconPath(activitySlug) {
  const icon = ACTIVITY_ICONS[activitySlug];
  if (!icon) return null;

  const [author, fileName] = icon;
  return `${REMOTE_ICON_BASE}/${author}/${fileName}.svg`;
}

async function canLoadImage(path) {
  if (!path || !/^https?:\/\//i.test(path)) return true;
  if (iconAvailability.has(path)) return iconAvailability.get(path);

  const result = await new Promise((resolve) => {
    const image = new Image();
    let settled = false;

    const finish = (available) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      image.onload = null;
      image.onerror = null;
      resolve(available);
    };

    const timeout = setTimeout(() => finish(false), ICON_LOAD_TIMEOUT_MS);
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = path;
  });

  iconAvailability.set(path, result);
  return result;
}

async function getActivityIcon(item) {
  const activitySlug = getActivitySlug(item);
  const remotePath = buildRemoteIconPath(activitySlug);

  if (remotePath && await canLoadImage(remotePath)) {
    return remotePath;
  }

  return LOCAL_FALLBACK_ICON;
}

function getManagedEffects(actor) {
  return actor.items.filter((item) =>
    item.type === "effect"
    && item.getFlag(MODULE_ID, "managed") === true
  );
}

function getCurrentActivity(actor) {
  return getManagedEffects(actor).at(0) ?? null;
}

function escapeHtml(value) {
  const div = document.createElement("div");
  div.textContent = String(value ?? "");
  return div.innerHTML;
}

function notify(key, data = {}) {
  if (!game.settings.get(MODULE_ID, "showNotifications")) return;
  ui.notifications?.info(game.i18n.format(key, data));
}

async function clearActivity(actor, { notifyUser = true } = {}) {
  const managedEffects = getManagedEffects(actor);
  if (managedEffects.length === 0) return false;

  await actor.deleteEmbeddedDocuments(
    "Item",
    managedEffects.map((effect) => effect.id)
  );

  if (notifyUser) {
    notify("MKPF2EEA.Notification.Cleared", { actor: actor.name });
  }

  return true;
}

async function setActivity(actor, actionItem, { toggle = true } = {}) {
  if (!actor || actor.documentName !== "Actor") {
    throw new Error("A valid Actor document is required.");
  }

  if (!isExplorationAction(actionItem)) {
    throw new Error("The supplied item is not a PF2e exploration action.");
  }

  if (!actor.isOwner) {
    ui.notifications?.warn(
      game.i18n.format("MKPF2EEA.Notification.NoPermission", { actor: actor.name })
    );
    return null;
  }

  const activitySlug = getActivitySlug(actionItem);
  const managedEffects = getManagedEffects(actor);
  const sameActivity = managedEffects.find(
    (effect) => effect.getFlag(MODULE_ID, "activitySlug") === activitySlug
  );

  const sameClickClears = game.settings.get(MODULE_ID, "sameClickClears");
  if (toggle && sameClickClears && sameActivity) {
    await actor.deleteEmbeddedDocuments(
      "Item",
      managedEffects.map((effect) => effect.id)
    );
    notify("MKPF2EEA.Notification.Cleared", { actor: actor.name });
    return null;
  }

  if (managedEffects.length > 0) {
    await actor.deleteEmbeddedDocuments(
      "Item",
      managedEffects.map((effect) => effect.id),
      { render: false }
    );
  }

  const icon = await getActivityIcon(actionItem);
  const safeActivityName = escapeHtml(actionItem.name);

  const effectSource = {
    name: `${EFFECT_PREFIX}: ${actionItem.name}`,
    type: "effect",
    img: icon,
    system: {
      description: {
        value: [
          `<p><strong>${safeActivityName}</strong></p>`,
          "<p>This character is performing this exploration activity.</p>",
          `<p><em>Managed automatically by ${escapeHtml(game.modules.get(MODULE_ID)?.title ?? MODULE_ID)}.</em></p>`
        ].join("")
      },
      duration: {
        value: -1,
        unit: "unlimited",
        sustained: false,
        expiry: null
      },
      level: {
        value: 0
      },
      rules: [],
      start: {
        value: Number(game.time?.worldTime) || 0,
        initiative: null
      },
      tokenIcon: {
        show: true
      },
      traits: {
        rarity: "common",
        value: []
      }
    },
    flags: {
      [MODULE_ID]: {
        managed: true,
        activitySlug,
        activityName: actionItem.name,
        originUuid: actionItem.uuid,
        icon,
        setByUserId: game.user.id
      }
    }
  };

  const created = await actor.createEmbeddedDocuments("Item", [effectSource]);
  const effect = created.at(0) ?? null;

  notify("MKPF2EEA.Notification.Set", {
    actor: actor.name,
    activity: actionItem.name
  });

  return effect;
}

async function resolveOriginActor(item, origin, message) {
  if (item?.actor) return item.actor;

  if (typeof origin?.actor === "string") {
    const originActor = await fromUuid(origin.actor);
    if (originActor?.documentName === "Actor") return originActor;
  }

  const actorId = message?.speaker?.actor;
  return actorId ? game.actors.get(actorId) ?? null : null;
}

async function handleExplorationMessage(message, userId) {
  // Every connected client receives createChatMessage. Only the creating
  // user's client is allowed to modify the actor, avoiding duplicate effects.
  const creatingUserId = userId ?? message.author?.id;
  if (game.user.id !== creatingUserId) return;

  const origin = message.flags?.pf2e?.origin;
  if (origin?.type !== "action" || typeof origin.uuid !== "string") return;

  const item = await fromUuid(origin.uuid);
  if (!isExplorationAction(item)) return;

  const actor = await resolveOriginActor(item, origin, message);
  if (!actor) {
    warn("Could not resolve an actor for exploration action", item.name, origin);
    return;
  }

  await setActivity(actor, item, { toggle: true });
}

Hooks.once("init", () => {
  game.settings.register(MODULE_ID, "sameClickClears", {
    name: "MKPF2EEA.Settings.SameClickClears.Name",
    hint: "MKPF2EEA.Settings.SameClickClears.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, "showNotifications", {
    name: "MKPF2EEA.Settings.ShowNotifications.Name",
    hint: "MKPF2EEA.Settings.ShowNotifications.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true
  });

  log("Initialized");
});

Hooks.once("ready", () => {
  if (game.system.id !== "pf2e") {
    ui.notifications?.error(
      game.i18n.format("MKPF2EEA.Notification.WrongSystem", {
        system: game.system.title
      })
    );
    return;
  }

  const api = Object.freeze({
    setActivity,
    clearActivity,
    getCurrentActivity,
    isExplorationAction,
    getActivityIcon
  });

  const module = game.modules.get(MODULE_ID);
  if (module) module.api = api;
  globalThis.MKPF2EExplorationActivities = api;

  log("Ready", {
    foundry: game.version,
    system: game.system.version
  });
});

Hooks.on("createChatMessage", async (message, _options, userId) => {
  if (game.system.id !== "pf2e") return;

  try {
    await handleExplorationMessage(message, userId);
  } catch (error) {
    console.error(`${MODULE_ID} | Failed to apply exploration activity`, error);
    ui.notifications?.error("MK PF2e Exploration Activities encountered an error. Check the console.");
  }
});
