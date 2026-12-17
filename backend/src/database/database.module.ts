import { Global, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { MONGOOSE_MODELS } from './schemas/all.schemas';

@Global()
@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => {
        const uri = process.env.MONGODB_URI || process.env.DATABASE_URL;
        if (!uri) {
          throw new Error('MONGODB_URI (or DATABASE_URL) is required to connect to MongoDB');
        }
        return { uri };
      },
    }),
    MongooseModule.forFeature(MONGOOSE_MODELS),
  ],
  exports: [MongooseModule],
})
export class DatabaseModule {}
