
interface ApiResponseOptions<T> {
  success: boolean;
  message: string;
  data?: T;
}

class ApiResponse<T> {
  public success: boolean;
  public message: string;
  public data: T | null;

  constructor({
    success,
    message,
    data,
  }: ApiResponseOptions<T>) {
    this.success = success;
    this.message = message;
    this.data = data ?? null;
  }
}

export default ApiResponse;

