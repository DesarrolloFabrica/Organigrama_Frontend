import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loginWithDevEmail, loginWithGoogleIdToken } from "./authService";
import { fetchApiBootStatus, isApiStartingResponse, waitForApiReady } from "./apiWarmup";

/** Respuestas sintéticas del backend. */
const starting503 = () =>
  new Response(
    JSON.stringify({ ok: false, status: "starting", message: "API iniciando: conectando a PostgreSQL..." }),
    { status: 503 },
  );
const live = (status: "starting" | "ready" | "failed") =>
  new Response(JSON.stringify({ ok: status === "ready", status }), { status: 200 });
const loginOk = () =>
  new Response(
    JSON.stringify({ accessToken: "token-sintetico", user: { personId: "500" } }),
    { status: 200 },
  );

const FAST = { bootWait: { intervalMs: 0, maxWaitMs: 5_000 } };

describe("arranque en frío del backend al iniciar sesión", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const urls = () => fetchMock.mock.calls.map((c) => (c as [string])[0].replace(/^.*\/api/, "/api"));

  it("503 'starting' → espera a /health/live y repite el login sin error", async () => {
    fetchMock
      .mockResolvedValueOnce(starting503())
      .mockResolvedValueOnce(live("starting"))
      .mockResolvedValueOnce(live("ready"))
      .mockResolvedValueOnce(loginOk());
    const onApiStarting = vi.fn();

    const result = await loginWithGoogleIdToken("id-token-sintetico", { ...FAST, onApiStarting });

    expect(result.accessToken).toBe("token-sintetico");
    expect(onApiStarting).toHaveBeenCalledTimes(1);
    expect(urls()).toEqual([
      "/api/auth/google",
      "/api/health/live",
      "/api/health/live",
      "/api/auth/google",
    ]);
    // Se reenvía la misma credencial.
    const bodies = fetchMock.mock.calls
      .filter((c) => (c as [string])[0].endsWith("/api/auth/google"))
      .map((c) => (c as [string, RequestInit])[1].body);
    expect(bodies).toEqual([
      JSON.stringify({ idToken: "id-token-sintetico" }),
      JSON.stringify({ idToken: "id-token-sintetico" }),
    ]);
  });

  it("el login dev también espera el arranque", async () => {
    fetchMock
      .mockResolvedValueOnce(starting503())
      .mockResolvedValueOnce(live("ready"))
      .mockResolvedValueOnce(loginOk());
    await expect(loginWithDevEmail("persona@example.test", FAST)).resolves.toMatchObject({
      accessToken: "token-sintetico",
    });
  });

  it("arranque fallido → mensaje claro, sin reintentar el login", async () => {
    fetchMock.mockResolvedValueOnce(starting503()).mockResolvedValueOnce(live("failed"));
    await expect(loginWithGoogleIdToken("x", FAST)).rejects.toThrow("El servicio no pudo iniciar");
    expect(urls()).toEqual(["/api/auth/google", "/api/health/live"]);
  });

  it("si vence el plazo → mensaje de servicio lento", async () => {
    fetchMock.mockResolvedValueOnce(starting503()).mockResolvedValue(live("starting"));
    await expect(
      loginWithGoogleIdToken("x", { bootWait: { intervalMs: 5, maxWaitMs: 30 } }),
    ).rejects.toThrow("tardando en iniciar");
  });

  it("otros errores no se reintentan y conservan el mensaje del backend", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Usuario no autorizado" }), { status: 401 }),
    );
    await expect(loginWithGoogleIdToken("x", FAST)).rejects.toThrow("Usuario no autorizado");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("un 503 que no es de arranque no se reintenta", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: "failed", message: "No se pudo conectar" }), { status: 503 }),
    );
    await expect(loginWithGoogleIdToken("x", FAST)).rejects.toThrow("No se pudo conectar");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("la espera tolera errores de red mientras el contenedor arranca", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(live("ready"));
    await expect(waitForApiReady({ intervalMs: 0, deadline: Date.now() + 5_000 })).resolves.toBe("ready");
  });

  it("estado y reconocimiento de la respuesta de arranque", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 200 }));
    await expect(fetchApiBootStatus()).resolves.toBe("unknown");
    expect(isApiStartingResponse(503, { status: "starting" })).toBe(true);
    expect(isApiStartingResponse(503, { status: "failed" })).toBe(false);
    expect(isApiStartingResponse(500, { status: "starting" })).toBe(false);
    expect(isApiStartingResponse(503, undefined)).toBe(false);
  });
});
