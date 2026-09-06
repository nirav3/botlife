import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { prisma } from '../lib/prisma';
import { generateWorkoutPlanReply, ChatTurn } from '../services/chat.service';

export const postWorkoutPlanChat = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { messages } = req.body as { messages: ChatTurn[] };

    // So the assistant's conversational replies (message/description/notes)
    // reference the user's actual km-or-mi / kg-or-lb preference instead of
    // defaulting to metric — fetched server-side (not trusting a client-sent
    // value) since it's already a field on the authenticated user's own
    // record. Structured plan fields stay canonical regardless — see
    // chat.service.ts.
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { unitSystem: true },
    });

    const reply = await generateWorkoutPlanReply(messages, user?.unitSystem ?? 'METRIC');
    res.json({ data: reply });
  } catch (err) {
    next(err);
  }
};
