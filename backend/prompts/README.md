# Prompts

Prompts do editor por LLM, **versionados por língua**:

```
prompts/
  en/   # inglês (agora)
  fr/   # francês (depois)
  pt/   # português (depois)
```

Convenções planejadas:

- Um arquivo por nível de interferência, ex.: `en/level-1.v1.md`, `en/level-2.v1.md`, `en/level-3.v1.md`.
- Nunca editar um prompt já usado em sessões reais: criar uma nova versão (`v2`) para que o campo
  `segments.versao_prompt` continue apontando para o texto exato que gerou cada segmento.
- Invariante em todos os níveis: **nunca mudar o sentido** do que a pessoa disse.
