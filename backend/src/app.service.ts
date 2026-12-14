// ही NestJS Service फाइल आहे: मुख्य Business Logic आणि MongoDB (Mongoose) सोबत डेटा व्यवहार येथे होतात.
import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Hello World!';
  }
}
