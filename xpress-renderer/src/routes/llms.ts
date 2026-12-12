import { Request, Response, NextFunction } from 'express';
import * as siteRepository from '../repositories/site-repository';

export async function llmsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
    const host = req.headers['host']?.split(':')[0];
    if (!host) {
        return next();
    }
    const site = await siteRepository.findByDomain(host);
    if (!site) {
        return next();
    }

    const llmsTxt = (site.site?.meta?.siteMeta?.llmsTxt || '').trim();
    if (!llmsTxt) {
        res.status(404).send('Not Found');
        return;
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(llmsTxt);
}
