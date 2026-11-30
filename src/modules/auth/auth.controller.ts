import type { Request, Response } from 'express';
import { User } from './user.model';
import { changePasswordSchema, loginSchema } from './auth.schema';
import * as service from './auth.service';

export async function login(req: Request, res: Response) {
  const { email, password } = loginSchema.parse(req.body);
  res.json(await service.login(email, password));
}

export async function me(req: Request, res: Response) {
  const user = await User.findById(req.user!.id);
  res.json({ user });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);
  res.json(await service.changePassword(req.user!.id, currentPassword, newPassword));
}
