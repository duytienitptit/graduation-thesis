import { DefaultValuePipe, Injectable, ParseIntPipe, PipeTransform, Query } from '@nestjs/common';

const PAGE_SIZE = 50;

@Injectable()
class AtLeastOnePipe implements PipeTransform<number, number> {
  transform(value: number) {
    return Math.max(1, value);
  }
}

/** `?page=` as a number from 1, defaulting to the first page. */
export const Page = () => Query('page', new DefaultValuePipe(1), ParseIntPipe, AtLeastOnePipe);

/** Prisma paging; staff lists may opt into a smaller page. */
export const pageArgs = (page: number, pageSize = PAGE_SIZE) => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});
