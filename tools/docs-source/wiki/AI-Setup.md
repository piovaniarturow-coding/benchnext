# AI setup

The optional assistant answers planning questions. The BenchNext solver uses local code for valuations, allocations and diagnostic rankings, including when the assistant is disabled.

## OpenAI

1. In **Settings → AI assistant**, select **OpenAI**.
2. Supply a model ID enabled for your project and an API key, or configure the startup environment with `OPENAI_API_KEY`.
3. Save your settings. Open a batch, choose **AI assistant**, enter a question and confirm the request.

The application uses the [OpenAI Responses API](https://developers.openai.com/api/reference/python/resources/responses/methods/create) with `store: false`. Provider charges and retention policies depend on your account. Keys entered in the GUI are encrypted at rest with a key file inside the private data directory. A saved workspace key takes precedence over an environment key. Removing the saved key restores the environment fallback if one is configured.

## Ollama

1. Run [Ollama](https://ollama.com/) on the BenchNext computer or an operator-managed server, with the desired model installed.
2. Select **Ollama** in Settings, enter the installed model ID and choose the loopback port. The default is 11434.
3. For Docker or a remote trusted model service, set `BENCH_OLLAMA_ORIGIN` on the app server to the service origin. For example, use `http://ollama:11434` when both services share a private network. The server override takes precedence over the GUI port.

BenchNext uses the [Ollama chat API](https://docs.ollama.com/api/chat) without streaming. Keep an unauthenticated model service on a private or loopback network.

## Data handling

Each request includes your question, projected totals, possible test outcomes and de-identified plan rows. BenchNext omits original device and part identifiers, names, notes, workspace identity and compatibility labels from the generated context. Your typed question is forwarded as written. Questions and answers stay in the open browser view for the selected batch. The assistant cannot modify evidence or allocations.
