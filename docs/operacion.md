# Operación

## Comprobar que funciona

- **Salud**: `GET /health` devuelve `200` y `ok`. Indica que el proceso responde; **no** comprueba el MCP del INE.
  ```bash
  curl -i http://localhost:8080/health
  ```
- **Portada**: `curl http://localhost:8080/` debe contener la frase «Entre … los salarios han …». Si contiene «Los datos del INE no están disponibles en este momento.», la aplicación está viva pero no consigue datos.
- **Compose**: `docker compose ps` muestra el estado de salud de `ine-mcp` y `app` (la app usa `/health` como healthcheck; el MCP, una conexión al puerto 8000).

## Registros

La aplicación escribe en la salida estándar/error:

- `mcp <serie> <herramienta>` por cada llamada al MCP (p. ej. `mcp ipc+salarios ine_select_operation`).
- `buildPage <error>` (stderr) cuando falla una carga.

```bash
docker compose logs -f app
docker compose logs -f ine-mcp
```

## Si falla una dependencia

Síntomas y qué hacer con el MCP del INE:

1. La portada muestra «Datos del dd/mm/aaaa a las hh:mm»: el INE o el MCP fallan, pero se sirve la última portada buena. Es correcto y temporal; arregla la causa.
2. La portada muestra «Los datos del INE no están disponibles…»: no hay respaldo (p. ej. se reinició la app con el MCP caído). Revisa `docker compose logs app` y `ine-mcp`.
3. Comprueba que el MCP está en marcha y que `INE_MCP_URL` es correcta; en Compose, que `ine-mcp` está `healthy` (el primer arranque tarda hasta unos 3 minutos).
4. Reinicia el MCP: `docker compose restart ine-mcp`. No hace falta reiniciar la app: reintenta en la siguiente visita tras caducar la caché (los fallos no se cachean). Para reflejar datos nuevos de inmediato, reinicia la app (la caché y el respaldo están en memoria).
5. Si la app no arranca con `INE_MCP_URL no definida`, define la variable.

Tiempos: 20 s por petición al MCP y 10 s por carga completa de la página.
