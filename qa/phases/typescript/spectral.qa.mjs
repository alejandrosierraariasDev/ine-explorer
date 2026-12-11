// Ruleset de Spectral del harness (propiedad del QE). F4 lo copia junto a las herramientas aisladas.
// extends: spectral:oas + @stoplight/spectral-owasp-ruleset@2.0.1; reglas propias del preset:
// 401/403/429 declarados, maxLength en strings y additionalProperties: false. Se falla desde "warn".
import { schema, truthy } from '@stoplight/spectral-functions';
import owasp from '@stoplight/spectral-owasp-ruleset';
import { oas } from '@stoplight/spectral-rulesets';

const OPERATIONS = '$.paths[*][get,put,post,delete,patch,options,head,trace]';

export default {
  extends: [
    [oas, 'recommended'],
    [owasp, 'recommended'],
  ],
  rules: {
    'qa-responses-401-403-429': {
      description: 'Cada operación declara 401, 403 y 429',
      severity: 'error',
      given: `${OPERATIONS}.responses`,
      then: {
        function: schema,
        functionOptions: { schema: { type: 'object', required: ['401', '403', '429'] } },
      },
    },
    'qa-string-max-length': {
      description: 'Todo string tiene maxLength',
      severity: 'error',
      given: "$..[?(@ && @.type === 'string')]",
      then: { field: 'maxLength', function: truthy },
    },
    'qa-no-additional-properties': {
      description: 'Todo objeto declara additionalProperties: false',
      severity: 'error',
      given: "$..[?(@ && @.type === 'object')]",
      then: {
        function: schema,
        functionOptions: {
          schema: {
            type: 'object',
            required: ['additionalProperties'],
            properties: { additionalProperties: { const: false } },
          },
        },
      },
    },
  },
};
