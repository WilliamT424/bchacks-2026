// Tests must never touch the network. Replace fetch with a stub that throws.

class UnmockedNetworkError extends Error {
  constructor(url: string) {
    super(`Unmocked network call to ${url}. All tests must mock external requests.`);
    this.name = "UnmockedNetworkError";
  }
}

globalThis.fetch = async (input: RequestInfo | URL): Promise<Response> => {
  const url = typeof input === "string" ? input : input.toString();
  throw new UnmockedNetworkError(url);
};

// Force mock modes for all tests
process.env.AI_MODE = "mock";
process.env.NET_MODE = "mock";

// Never touch the real database, never see a real API key, never inherit a PIN from the shell.
process.env.DATABASE_PATH = ":memory:";
delete process.env.ANTHROPIC_API_KEY;
delete process.env.APP_PIN;
delete process.env.REPORT_SIGNING_KEY;
