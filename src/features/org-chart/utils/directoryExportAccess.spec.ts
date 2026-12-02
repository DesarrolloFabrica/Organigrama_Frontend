import { describe, expect, it, vi } from "vitest";
import {
  fetchCurrentDirectoryExportAccess,
  sameDirectoryExportAccess,
  getDirectoryExportAccess,
  hasAnyDirectoryExport,
  resyncDirectoryExportAccess,
  withDirectoryExportAccess,
} from "./directoryExportAccess";

const HTML = "ORG_DIRECTORY_EXPORT_HTML";
const XLS = "ORG_DIRECTORY_EXPORT_XLS";
const PDF = "ORG_DIRECTORY_EXPORT_PDF";
const LEGACY = ["ORG_ADMIN", "ORG_READ_ALL", "ORG_CONTACT_READ_ALL"];

describe("getDirectoryExportAccess", () => {
  it.each([
    [[], { html: false, xls: false, pdf: false }],
    [[HTML], { html: true, xls: false, pdf: false }],
    [[XLS], { html: false, xls: true, pdf: false }],
    [[HTML, XLS], { html: true, xls: true, pdf: false }],
    [[PDF], { html: false, xls: false, pdf: true }],
    [[HTML, XLS, PDF], { html: true, xls: true, pdf: true }],
  ])("permisos %j → %j", (permissions, expected) => {
    expect(getDirectoryExportAccess({ permissions })).toEqual(expected);
  });

  it("ORG_ADMIN / ORG_READ_ALL / ORG_CONTACT_READ_ALL no muestran botones", () => {
    const access = getDirectoryExportAccess({ permissions: LEGACY });
    expect(access).toEqual({ html: false, xls: false, pdf: false });
    expect(hasAnyDirectoryExport(access)).toBe(false);
  });

  it("solo con el permiso PDF también hay acciones (barra visible)", () => {
    expect(hasAnyDirectoryExport(getDirectoryExportAccess({ permissions: [PDF] }))).toBe(true);
  });

  it("sin usuario o sin permisos no hay acciones", () => {
    expect(hasAnyDirectoryExport(getDirectoryExportAccess(null))).toBe(false);
    expect(hasAnyDirectoryExport(getDirectoryExportAccess(undefined))).toBe(false);
  });
});

describe("withDirectoryExportAccess", () => {
  it("ajusta solo los códigos de exportación y conserva el resto", () => {
    expect(
      withDirectoryExportAccess([...LEGACY, HTML, XLS], { html: false, xls: true, pdf: false }),
    ).toEqual([...LEGACY, XLS]);
    expect(withDirectoryExportAccess(LEGACY, { html: true, xls: false, pdf: false })).toEqual([
      ...LEGACY,
      HTML,
    ]);
    expect(
      withDirectoryExportAccess([...LEGACY, PDF, HTML], { html: true, xls: false, pdf: false }),
    ).toEqual([...LEGACY, HTML]);
    expect(withDirectoryExportAccess(LEGACY, { html: false, xls: false, pdf: true })).toEqual([
      ...LEGACY,
      PDF,
    ]);
  });
});

describe("fetchCurrentDirectoryExportAccess (al montar la barra)", () => {
  it("refleja una concesión posterior al login", async () => {
    const fresh = await fetchCurrentDirectoryExportAccess(
      vi.fn().mockResolvedValue({ html: true, xls: true, pdf: true }),
    );
    expect(fresh).toEqual({ html: true, xls: true, pdf: true });
    expect(
      sameDirectoryExportAccess(getDirectoryExportAccess({ permissions: [] }), fresh!),
    ).toBe(false);
  });

  it("refleja una revocación posterior al login", async () => {
    await expect(
      fetchCurrentDirectoryExportAccess(vi.fn().mockResolvedValue({ html: false, xls: false, pdf: false })),
    ).resolves.toEqual({ html: false, xls: false, pdf: false });
  });

  it("si la consulta falla devuelve null (se conserva la sesión)", async () => {
    await expect(
      fetchCurrentDirectoryExportAccess(vi.fn().mockRejectedValue(new Error("401"))),
    ).resolves.toBeNull();
  });

  it("backend anterior sin el formato PDF → pdf: false", async () => {
    await expect(
      fetchCurrentDirectoryExportAccess(vi.fn().mockResolvedValue({ html: true, xls: true })),
    ).resolves.toEqual({ html: true, xls: true, pdf: false });
  });

  it("sameDirectoryExportAccess compara los tres formatos", () => {
    const base = { html: true, xls: false, pdf: false };
    expect(sameDirectoryExportAccess(base, { ...base })).toBe(true);
    expect(sameDirectoryExportAccess(base, { ...base, xls: true })).toBe(false);
    expect(sameDirectoryExportAccess(base, { ...base, pdf: true })).toBe(false);
  });
});

describe("resyncDirectoryExportAccess (tras un 403)", () => {
  it("usa los permisos vigentes que devuelve el backend", async () => {
    const fetchCurrent = vi.fn().mockResolvedValue({ html: false, xls: true, pdf: true });
    await expect(
      resyncDirectoryExportAccess("html", { html: true, xls: true, pdf: true }, fetchCurrent),
    ).resolves.toEqual({ html: false, xls: true, pdf: true });
    expect(fetchCurrent).toHaveBeenCalledTimes(1);
  });

  it("si la consulta falla, retira al menos el formato rechazado", async () => {
    const fetchCurrent = vi.fn().mockRejectedValue(new Error("red"));
    await expect(
      resyncDirectoryExportAccess("xls", { html: true, xls: true, pdf: true }, fetchCurrent),
    ).resolves.toEqual({ html: true, xls: false, pdf: true });
    await expect(
      resyncDirectoryExportAccess("pdf", { html: true, xls: true, pdf: true }, fetchCurrent),
    ).resolves.toEqual({ html: true, xls: true, pdf: false });
  });

  it("normaliza respuestas incompletas a false", async () => {
    const fetchCurrent = vi.fn().mockResolvedValue({ html: true });
    await expect(
      resyncDirectoryExportAccess("xls", { html: true, xls: true, pdf: true }, fetchCurrent as never),
    ).resolves.toEqual({ html: true, xls: false, pdf: false });
  });
});
