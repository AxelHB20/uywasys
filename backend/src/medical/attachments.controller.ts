import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';
import { IMMUTABLE_PRIVATE } from '../common/http/cache.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { CurrentUser } from '../common/auth/current-user.decorator.js';
import { Roles } from '../common/auth/roles.decorator.js';
import {
  FRONT_DESK_ROLES,
  CLINICAL_ROLES,
} from '../common/auth/staff-roles.js';
import {
  AttachmentsService,
  MAX_ATTACHMENT_BYTES,
} from './attachments.service.js';
import type {
  AttachmentView,
  UploadedAttachment,
} from './attachments.service.js';
import {
  ListAttachmentsQuery,
  UploadAttachmentDto,
  VoidAttachmentDto,
} from './dto/attachment.dto.js';

/** Fotos, análisis y radiografías de la historia clínica. */
@Controller()
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Roles(...CLINICAL_ROLES)
  @Get('pets/:id/attachments')
  list(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: ListAttachmentsQuery,
  ): Promise<AttachmentView[]> {
    return this.attachments.list(user.clinicId, id, query);
  }

  @Roles(...FRONT_DESK_ROLES)
  @Post('pets/:id/attachments')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 },
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UploadAttachmentDto,
    @UploadedFile() file: UploadedAttachment | undefined,
    @Req() req: Request,
  ): Promise<AttachmentView> {
    return this.attachments.upload(user, id, dto, file, req.ip);
  }

  @Roles(...CLINICAL_ROLES)
  @Get('attachments/:id/file')
  async file(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return sendFile(res, await this.attachments.file(user.clinicId, id));
  }

  /** Miniatura para la lista de archivos (el original se abre con /file) */
  @Roles(...CLINICAL_ROLES)
  @Get('attachments/:id/thumb')
  async thumb(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    return sendFile(res, await this.attachments.thumb(user.clinicId, id));
  }

  @Roles(...FRONT_DESK_ROLES)
  @Post('attachments/:id/void')
  void(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VoidAttachmentDto,
    @Req() req: Request,
  ): Promise<AttachmentView> {
    return this.attachments.void(user, id, dto, req.ip);
  }
}

/**
 * Un archivo subido nunca cambia (se anula, no se reemplaza): el navegador lo guarda y no lo
 * vuelve a bajar. "private": solo en el navegador de quien lo abrió, nunca en un proxy.
 */
function sendFile(
  res: Response,
  file: { data: Buffer; mime: string; fileName: string },
): StreamableFile {
  res.setHeader('Cache-Control', IMMUTABLE_PRIVATE);
  return new StreamableFile(file.data, {
    type: file.mime,
    length: file.data.length,
    disposition: `inline; filename="${file.fileName}"`,
  });
}
