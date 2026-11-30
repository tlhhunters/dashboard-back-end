import type { Request, Response } from 'express';
import { z } from 'zod';
import { objectId } from '../../common/utils/http';
import { SECTION_KEYS } from './content.keys';
import * as service from './content.service';

const publishSchema = z.object({
  note: z.string().trim().max(500).default(''),
  sections: z.array(z.enum(SECTION_KEYS as [string, ...string[]])).optional(),
});

/** Everything the dashboard needs in one call: drafts, published copies and which sections differ. */
export async function state(_req: Request, res: Response) {
  res.json(await service.getState());
}

export async function getSection(req: Request, res: Response) {
  res.json(await service.getSection(String(req.params.key)));
}

export async function saveDraft(req: Request, res: Response) {
  const { value } = z.object({ value: z.unknown() }).parse(req.body);
  res.json(await service.saveDraft(String(req.params.key), value, req.user!));
}

export async function importDrafts(req: Request, res: Response) {
  const values = z.record(z.unknown()).parse(req.body);
  res.json(await service.saveDrafts(values, req.user!));
}

export async function publish(req: Request, res: Response) {
  const { note, sections } = publishSchema.parse(req.body ?? {});
  res.status(201).json(await service.publish(note, req.user!, sections as never));
}

export async function discard(req: Request, res: Response) {
  const { key } = z.object({ key: z.string().optional() }).parse(req.body ?? {});
  res.json(await service.discard(key));
}

export async function releases(_req: Request, res: Response) {
  res.json({ items: await service.listReleases() });
}

export async function restore(req: Request, res: Response) {
  res.json(await service.restoreRelease(objectId.parse(req.params.id), req.user!));
}
