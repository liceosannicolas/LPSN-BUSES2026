export const Storage = {
  get(key, fallback=null){
    try{
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    }catch(e){
      console.warn("Storage.get failed", key, e);
      return fallback;
    }
  },
  set(key, value){
    localStorage.setItem(key, JSON.stringify(value));
  },
  del(key){
    localStorage.removeItem(key);
  }
};
