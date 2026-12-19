# Observability

[Docs](../README.md) › Infrastructure and operations

## Goals

- Follow one request across logs.

## Flow

Logs are JSON. Every response carries a request identifier. A health route reports liveness. A system information route reports the server mode and whether the development login, uploads and the scheduler are configured.

## Limits and known gaps

- The request logger sets the identifier but does not log the request. Beyond that, the code adds no metrics, tracing or alerting.
