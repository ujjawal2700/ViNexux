import apiClient from '../api/axios';
const shippingService={
 async list(orderId){return (await apiClient.get(orderId?`/admin/enquiries/${orderId}/couriers`:'/admin/shipping')).data.data.partners;},
 async save(id,data){return (await apiClient[id?'put':'post'](`/admin/shipping${id?`/${id}`:''}`,data)).data;},
 async remove(id){return (await apiClient.delete(`/admin/shipping/${id}`)).data;}
};
export default shippingService;
