import { DefaultValuePipe, Injectable, ParseIntPipe, PipeTransform, Query } from '@nestjs/common';

const PAGE_SIZE = 50;

@Injectable()
class AtLeastOnePipe implements PipeTransform<number, number> {
  transform(value: number) {
    return Math.max(1, value);
  }
}

/** `?page=` as a number from 1, defaulting to the first page. */
export const Page = () =>
  Query('page', new DefaultValuePipe(1), ParseIntPipe, AtLeastOnePipe);

/** Prisma's skip and take for a 50-row page. */
export const pageArgs = (page: number) => ({ skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
