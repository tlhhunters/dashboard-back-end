import type { Request, Response } from 'express';
import { ApiError } from '../../common/errors/ApiError';
import { objectId } from '../../common/utils/http';
import { User } from '../auth/user.model';
import { createUserSchema, updateUserSchema } from '../auth/auth.schema';
import { hashPassword } from '../auth/auth.service';

const activeOwners = () => User.countDocuments({ role: 'owner', active: true });

export async function list(_req: Request, res: Response) {
  res.json({ items: await User.find().sort({ createdAt: 1 }) });
}

export async function create(req: Request, res: Response) {
  const { password, ...data } = createUserSchema.parse(req.body);
  if (await User.exists({ email: data.email })) throw ApiError.conflict('A user with this email already exists');
  const user = await User.create({ ...data, passwordHash: await hashPassword(password) });
  res.status(201).json({ user });
}

export async function update(req: Request, res: Response) {
  const id = objectId.parse(req.params.id);
  const { password, ...data } = updateUserSchema.parse(req.body);
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');

  // Never leave the site without an active owner.
  const losesOwner = user.role === 'owner' && ((data.role && data.role !== 'owner') || data.active === false);
  if (losesOwner && (await activeOwners()) <= 1) throw ApiError.badRequest('At least one active owner is required');

  Object.assign(user, data);
  if (password) {
    user.passwordHash = await hashPassword(password);
    user.passwordChangedAt = new Date();
  }
  await user.save();
  res.json({ user });
}

export async function remove(req: Request, res: Response) {
  const id = objectId.parse(req.params.id);
  if (id === req.user!.id) throw ApiError.badRequest('You cannot delete your own account');
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'owner' && (await activeOwners()) <= 1) throw ApiError.badRequest('At least one active owner is required');
  await user.deleteOne();
  res.status(204).end();
}
