export const BASE_API_URL = process.env.NEXT_PUBLIC_API_URL ? process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '') : 'http://127.0.0.1:8000';
export const api_url = `${BASE_API_URL}/api`;

export const API_ENDPOINTS = {
  // Auth & User
  REGISTER: `${api_url}/register`,
  LOGIN: `${api_url}/login`,
  UPDATE_USER: (id: string) => `${api_url}/updateuserbyid/${id}`,

  // Sidebar management
  SYNC_SIDEBAR: `${api_url}/sync-user-sidebars`,
  GETSIDEBAR: `${api_url}/getallusersidebar`,
  UPDATE_STATUS_SIDEBAR: `${api_url}/sidebars/update-status`,

  // Operator management
  GETOperator: `${api_url}/getoperator`,
  TAMBAHOperator: `${api_url}/tambahoperator`,
  UPDATEOperator: (id: string) => `${api_url}/updateoperator/${id}`,
  DELETEOperator: (id: string) => `${api_url}/deleteoperator/${id}`,
};
