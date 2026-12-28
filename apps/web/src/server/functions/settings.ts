import { createServerFn } from "@tanstack/react-start";
import { Schema } from "effect";

import { SettingsPatch, SettingsStore } from "../services/settings";
import { runServer } from "./run";

export const getSettings = createServerFn({ method: "GET" }).handler(() =>
  runServer(SettingsStore.use((store) => store.get)),
);

export const updateSettings = createServerFn({ method: "POST" })
  .validator(Schema.toStandardSchemaV1(SettingsPatch))
  .handler(({ data }) => runServer(SettingsStore.use((store) => store.update(data))));
