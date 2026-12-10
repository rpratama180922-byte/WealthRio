import crypto from 'node:crypto';
import { db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import type { DomainEventName, DomainEventRecord } from '../../lib/sharedContracts.ts';

export type DomainEventListener = (event: DomainEventRecord) => void | Promise<void>;

const MAX_RECENT_EVENTS = 250;
const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;

class DomainEventBusService {
  private readonly listeners = new Map<DomainEventName | '*', Set<DomainEventListener>>();
  private readonly recentEvents: DomainEventRecord[] = [];
  private readonly idempotencyCache = new Map<string, number>();

  subscribe(eventName: DomainEventName | '*', listener: DomainEventListener): () => void {
    const set = this.listeners.get(eventName) ?? new Set<DomainEventListener>();
    set.add(listener);
    this.listeners.set(eventName, set);
    return () => {
      set.delete(listener);
    };
  }

  private pruneIdempotency(now: number) {
    for (const [key, expiresAt] of this.idempotencyCache.entries()) {
      if (expiresAt <= now) {
        this.idempotencyCache.delete(key);
      }
    }
  }

  async publish<TPayload extends Record<string, unknown>>(params: {
    eventName: DomainEventName;
    idempotencyKey?: string;
    actorId?: string | null;
    entityType: string;
    entityId: string;
    sourceModule: string;
    payload: TPayload;
    persistAudit?: boolean;
  }): Promise<DomainEventRecord<TPayload>> {
    const now = Date.now();
    this.pruneIdempotency(now);

    const idemKey =
      params.idempotencyKey?.trim() ||
      `${params.eventName}:${params.entityType}:${params.entityId}:${Math.floor(now / 1000)}`;

    const alreadySeen = this.idempotencyCache.has(idemKey);
    if (alreadySeen) {
      const dedupRecord: DomainEventRecord<TPayload> = {
        eventId: crypto.randomUUID(),
        eventName: params.eventName,
        idempotencyKey: idemKey,
        occurredAt: new Date(now).toISOString(),
        actorId: params.actorId ?? 'system',
        entityType: params.entityType,
        entityId: params.entityId,
        sourceModule: params.sourceModule,
        payload: params.payload,
        deliveryAttempts: 0,
        status: 'DEDUPLICATED',
      };
      return dedupRecord;
    }

    this.idempotencyCache.set(idemKey, now + IDEMPOTENCY_TTL_MS);

    const record: DomainEventRecord<TPayload> = {
      eventId: crypto.randomUUID(),
      eventName: params.eventName,
      idempotencyKey: idemKey,
      occurredAt: new Date(now).toISOString(),
      actorId: params.actorId ?? 'system',
      entityType: params.entityType,
      entityId: params.entityId,
      sourceModule: params.sourceModule,
      payload: params.payload,
      deliveryAttempts: 1,
      status: 'DISPATCHED',
    };

    const targets = [
      ...(this.listeners.get(params.eventName) ?? []),
      ...(this.listeners.get('*') ?? []),
    ];

    let failed = false;
    for (const fn of targets) {
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          await fn(record);
          break;
        } catch {
          record.deliveryAttempts = Math.max(record.deliveryAttempts, attempt + 1);
          if (attempt === 2) {
            failed = true;
          }
        }
      }
    }
    if (failed) {
      record.status = 'FAILED';
    }

    this.recentEvents.unshift(record);
    if (this.recentEvents.length > MAX_RECENT_EVENTS) {
      this.recentEvents.length = MAX_RECENT_EVENTS;
    }

    if (params.persistAudit !== false) {
      try {
        const isUuid =
          typeof params.actorId === 'string' &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(params.actorId);
        await db.insert(auditLogs).values({
          userId: isUuid ? params.actorId! : null,
          action: `EVENT:${params.eventName}`,
          entityType: params.entityType,
          entityId: params.entityId,
          metadata: {
            eventId: record.eventId,
            idempotencyKey: record.idempotencyKey,
            sourceModule: params.sourceModule,
            payload: params.payload,
            status: record.status,
          },
        });
      } catch {
        // Non-blocking audit persistence in degraded/test DB conditions
      }
    }

    return record;
  }

  getRecentEvents(limit = 40): DomainEventRecord[] {
    return this.recentEvents.slice(0, Math.max(1, Math.min(MAX_RECENT_EVENTS, limit)));
  }

  clearForTests() {
    this.recentEvents.length = 0;
    this.idempotencyCache.clear();
  }
}

export const domainEventBus = new DomainEventBusService();
