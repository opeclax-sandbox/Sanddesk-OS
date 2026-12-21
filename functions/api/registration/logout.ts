import { proxyRegistrationRequest } from "../../../_shared/registration-proxy";
interface Env { SANDDESK_BACKEND_URL?: string }
export const onRequestPost: PagesFunction<Env> = ({ request, env }) => proxyRegistrationRequest(request, env);
