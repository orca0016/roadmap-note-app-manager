package com.masir.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

public class QuickNoteImageActivity extends Activity {
    private static final int PICK=41;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        if(state==null){
            try{
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE);
                startActivityForResult(i,PICK);
            }catch(Exception e){finish();}
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        String image=null;
        if(request==PICK && result==RESULT_OK && data!=null && data.getData()!=null){
            try{
                Uri uri=data.getData();
                BitmapFactory.Options o=new BitmapFactory.Options();o.inJustDecodeBounds=true;
                try(InputStream in=getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,o);}
                if(o.outWidth<=0||o.outHeight<=0)throw new IllegalArgumentException();
                int sample=1;while(Math.max(o.outWidth,o.outHeight)/sample>1600)sample*=2;
                o.inJustDecodeBounds=false;o.inSampleSize=sample;
                Bitmap b;try(InputStream in=getContentResolver().openInputStream(uri)){b=BitmapFactory.decodeStream(in,null,o);}
                if(b==null)throw new IllegalArgumentException();
                ByteArrayOutputStream out=new ByteArrayOutputStream();b.compress(Bitmap.CompressFormat.JPEG,78,out);b.recycle();
                image="data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);
            }catch(Exception|OutOfMemoryError e){Toast.makeText(this,"خواندن عکس ممکن نشد",Toast.LENGTH_SHORT).show();}
        }
        if(request==PICK)BubbleService.deliverImage(image);
        finish();
    }
}
