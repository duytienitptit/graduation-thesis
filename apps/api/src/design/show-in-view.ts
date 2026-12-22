import { NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { ProductViewType } from '../generated/prisma/enums.js';
import type { Answers } from './answers.js';
import { pickBackAnswers, restoreBackAnswers } from './back-answers.js';

interface ViewImage {
  id: string;
  sessionId: string;
  type: ProductViewType;
  versionId: string | null;
}

/**
 * Puts a new image in a view, for the customer to approve. A new front also takes back the approval
 * of the pictures that show it, such as the close-up. The back prints its own name and number, so it
 * keeps its approval.
 */
export async function showInView(tx: Prisma.TransactionClient, viewId: string, versionId: string) {
  const view = await tx.productView.update({
    where: { id: viewId },
    data: { versionId, status: 'READY' },
  });
  if (view.type === 'BACK') await rememberBack(tx, view);
  if (view.type !== 'FRONT') return;
  await tx.productView.updateMany({
    where: { sessionId: view.sessionId, type: { notIn: ['FRONT', 'BACK'] }, status: 'APPROVED' },
    data: { status: 'READY' },
  });
}

/**
 * Keeps the saved back answers with the back's image, unless it has some already. Nothing changes
 * them while an image is being made, so they are the ones it was made from.
 */
export async function rememberBack(
  tx: Prisma.TransactionClient,
  view: { sessionId: string; versionId: string | null },
) {
  if (!view.versionId) return;
  const session = await tx.designSession.findUniqueOrThrow({ where: { id: view.sessionId } });
  await tx.designVersion.updateMany({
    where: { id: view.versionId, backAnswers: { equals: Prisma.DbNull } },
    data: { backAnswers: pickBackAnswers(session) as Prisma.InputJsonObject },
  });
}

/**
 * Every image a view has had: the AI's, a designer's final, and for the front also the images from
 * before the views existed.
 */
export const versionsOfView = (view: ViewImage) =>
  ({
    sessionId: view.sessionId,
    OR: [
      ...(view.versionId ? [{ id: view.versionId }] : []),
      { aiJob: { viewId: view.id } },
      { finalInTasks: { some: { targetViewId: view.id, status: 'DONE' } } },
      ...(view.type === 'FRONT'
        ? [{ source: 'AI' as const, NOT: { aiJob: { kind: 'VIEW' as const } } }]
        : []),
    ],
  }) satisfies Prisma.DesignVersionWhereInput;

/**
 * The customer goes on from one of the view's images, maybe an earlier one: it becomes the view's
 * image, and an image of the back brings back the name and number it shows, so the saved answers
 * always match the picture. Call it under `lockSession`.
 */
export async function goOnFrom(tx: Prisma.TransactionClient, view: ViewImage, versionId: string) {
  const version = await tx.designVersion.findFirst({
    where: { AND: [{ id: versionId }, versionsOfView(view)] },
  });
  if (!version) throw new NotFoundException('Version not found');
  if (versionId !== view.versionId) {
    if (view.type === 'BACK') await rememberBack(tx, view);
    await showInView(tx, view.id, versionId);
  }
  if (view.type !== 'BACK' || !version.backAnswers) return;
  const session = await tx.designSession.findUniqueOrThrow({ where: { id: view.sessionId } });
  await tx.designSession.update({
    where: { id: session.id },
    data: {
      answers: restoreBackAnswers(
        session,
        version.backAnswers as Answers,
      ) as Prisma.InputJsonObject,
    },
  });
}
