import { createServerFn } from "@tanstack/react-start";

export const getBoard = createServerFn({ method: "GET" }).handler(async () => {
  const { loadSheet } = await import("./card.server");
  return loadSheet();
});

export const getDailyCard = createServerFn({ method: "GET" }).handler(async () => {
  const { loadStoredCard } = await import("./card.server");
  return loadStoredCard();
});

export const getCardStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { loadCardStatus } = await import("./status.server");
  return loadCardStatus();
});

export const buildDailyCard = createServerFn({ method: "POST" }).handler(async () => {
  const { buildSharedCard } = await import("./card.server");
  return buildSharedCard();
});

export const buildLottery = createServerFn({ method: "POST" }).handler(async () => {
  const { buildLotteryCard } = await import("./card.server");
  return buildLotteryCard();
});


